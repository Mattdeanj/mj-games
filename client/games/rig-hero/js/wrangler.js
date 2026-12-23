import * as T from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/GLTFLoader.js";
import { MUD, DIRT, SAND, GRAVEL } from "./surfaces.js";

// Keep the existing nodes, material uniforms, equipment and wheel poses alive.
// Only exchange geometry, using the authored body and shared wheel as templates.
function detailLevels(root, shell, wheels) {
  const parts = (group, prefix) => group.children.filter((o) => o.isMesh).map((o) => [prefix + o.material.name, o]);
  const slots = [
    ...parts(shell, "B"),
    ...parts(shell.getObjectByName("Spare"), "W"),
    ...wheels.flatMap((w) => parts(w.spin.children[0], "W")),
  ];
  const cache = new Map([["drive", new Map(slots.map(([k, m]) => [k, m.geometry]))]]);
  const requested = new Set(),
    abort = new AbortController();
  let goal = (root.userData.level = "drive");
  function apply() {
    const selected = cache.has(goal) ? goal : "drive";
    const set = cache.get(selected);
    if (!set || root.userData.level === selected) return;
    for (const [key, m] of slots) {
      m.visible = set.has(key);
      if (m.visible) m.geometry = set.get(key);
    }
    root.userData.level = selected;
  }
  async function load(level) {
    requested.add(level);
    const url = new URL("../models/jeep-wrangler-jl-" + level + ".glb", import.meta.url);
    const [{ MeshoptDecoder }, res] = await Promise.all([
      import("../vendor/meshopt_decoder.module.js"),
      fetch(url, { signal: abort.signal }),
    ]);
    if (!res.ok) throw Error(String(res.status));
    const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await res.arrayBuffer(), "");
    const set = new Map(
      [...parts(scene.getObjectByName("Body"), "B"), ...parts(scene.getObjectByName("FL"), "W")].map(([k, m]) => [k, m.geometry]),
    );
    scene.traverse((m) => {
      if (m.isMesh) m.material.dispose();
    });
    if (abort.signal.aborted) {
      set.forEach((g) => g.dispose());
      return;
    }
    cache.set(level, set);
    apply();
  }
  return {
    choose(d, quality) {
      goal = d > 32 ? "distant" : d > 14 ? "far" : d < 6.25 && quality !== "low" ? "close" : "drive";
      if (!cache.has(goal)) {
        if (!requested.has(goal))
          load(goal).catch((e) => {
            if (!abort.signal.aborted) console.warn("Wrangler detail unavailable", e);
          });
      }
      apply();
    },
    dispose() {
      abort.abort();
      cache.forEach((set) => set.forEach((g) => g.dispose()));
      cache.clear();
    },
  };
}
function suspension(root, shocks, steel, veh, axles) {
  // A shallow ribbed cover on the unscaled differential housing.
  for (const [i, axle] of axles.entries()) {
    const differential = axle.children[0],
      sign = i ? 1 : -1;
    const plate = new T.Mesh(new T.CylinderGeometry(0.112, 0.116, 0.048, 10).rotateX(Math.PI / 2), steel);
    plate.position.z = sign * (veh.r - veh.clr - 0.018);
    differential.add(plate);
    for (let k = -1; k <= 1; k++) {
      const rib = new T.Mesh(new T.BoxGeometry(0.015, 0.172, 0.016), steel);
      rib.position.set(k * 0.048, 0, sign * 0.025);
      plate.add(rib);
    }
  }
  const helix = Array.from(
    { length: 121 },
    (_, i) => new T.Vector3(0.059 * Math.cos(i * 0.34), i / 133 - 0.45, 0.059 * Math.sin(i * 0.34)),
  );
  const spring = new T.TubeGeometry(new T.CatmullRomCurve3(helix), 120, 0.011, 7);
  for (const s of shocks) s.add(new T.Mesh(spring, steel));
  const rods = Array.from({ length: 6 }, (_, i) => {
    const r = i < 4 ? 0.024 : 0.042,
      m = new T.Mesh(new T.CylinderGeometry(r, r, 1, 12), steel);
    root.add(m);
    return m;
  });
  const a = new T.Vector3(),
    b = new T.Vector3(),
    up = new T.Vector3(0, 1, 0),
    p = [];
  return () => {
    for (const [i, m] of rods.entries()) {
      const w = veh.wheels[i % 4];
      if (i < 4) {
        veh.toWorld(w.lx * 0.59, veh.hBelly - veh.cgH + 0.085, w.lz * 0.54, p);
        b.set(w.cx, w.cy, w.cz).lerp(axles[i >> 1].position, 0.32);
      } else {
        veh.toWorld(0, veh.hBelly - veh.cgH + 0.144, 0, p);
        b.copy(axles[i - 4].position);
      }
      a.fromArray(p);
      m.position.lerpVectors(a, b, 0.5);
      m.scale.y = a.distanceTo(b);
      m.quaternion.setFromUnitVectors(up, a.sub(b).normalize());
    }
  };
}
// Wheel local X is the axle. Project gravity into the rolling plane, so
// the contact patch stays below the hub even as the tread rotates.
function tire(wheel, veh, i) {
  const axis = wheel.spin.children[0];
  const mesh = axis.children.find((o) => o.material.name === "Rubber");
  const base = mesh.material,
    m = (mesh.material = base.clone()),
    squash = { value: 0 };
  m.customProgramCacheKey = () => "jl-flex";
  m.onBeforeCompile = (shader) => {
    base.onBeforeCompile(shader);
    shader.uniforms.flex = squash;
    shader.vertexShader =
      "uniform float flex;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
    #include <begin_vertex>
    vec2 vertical=normalize(vec2(modelMatrix[1].y,modelMatrix[2].y)+vec2(1.e-7));
    float depth=-dot(position.yz,vertical);
    float patchWeight=smoothstep(.18,.395,depth);
    transformed.yz+=vertical*patchWeight*flex;
    transformed.x+=sign(position.x)*patchWeight*flex*.6;`,
      );
  };
  return () => {
    const wh = veh.wheels[i];
    squash.value = wh.contact ? (wh.flat ? veh.r * 0.14 : 0.018 * Math.min(1, veh.air)) / axis.scale.x : 0;
  };
}
export function wrangler(root, shell, wheels, shocks, axles, steel, veh, finishes) {
  const body = shell.parent;
  const levels = detailLevels(root, shell, wheels),
    links = suspension(root, shocks, steel, veh, axles);
  const flex = wheels.map((w, i) => tire(w, veh, i));
  const wet = { value: 0 },
    spray = { value: new T.Vector4(0, 0, 0, 0) },
    soilTint = { value: new T.Color(1, 1, 1) },
    dust = { value: 0 };
  // Update one face per capture, with the rig excluded from its own reflection.
  const target = new T.WebGLCubeRenderTarget(64, { minFilter: T.LinearFilter, generateMipmaps: false });
  const cube = new T.CubeCamera(0.25, 2500, target),
    reflection = { value: 0 },
    origin = new T.Vector3(Infinity, 0, 0);
  let frame = 0,
    faces = 0;
  for (const key of ["Paint", "Trim", "Glass", "Privacy", "Crystal", "Rubber"]) {
    const m = finishes.get(key),
      coat = m.onBeforeCompile.bind(m);
    const glass = m.transparent,
      reflect = glass || key === "Paint";
    m.customProgramCacheKey = () => "jl-" + key;
    m.onBeforeCompile = (shader) => {
      coat(shader);
      Object.assign(shader.uniforms, { wet, spray, soilTint, dust, localSky: { value: target.texture }, reflection });
      shader.fragmentShader =
        `uniform float wet,dust,reflection;
    uniform vec4 spray;
    uniform vec3 soilTint;
    uniform samplerCube localSky;
    ` + shader.fragmentShader;
      if (!glass)
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "soil=min(.94,soil);",
            `
      vec2 localSpray=mix(spray.xz,spray.yw,smoothstep(-.2,.2,panelPos.x));
      vec2 delta=panelPos.zz-vec2(-1.5,1.5)-.54*panelPos.y;
      float stain=dot(localSpray,exp(-delta*delta*3.1));
      soil=min(.94,soil+stain*heightFade*(mask.g+micro.g*.43)+dust*.22*mask.b);
      float grain=texture2D(sprayMap,uvD*6.2).r-.5;
      diffuseColor.rgb*=1.+grain*.24;
    `,
          )
          .replace("sediment,soil", "sediment*soilTint*(1.-.42*wet),soil")
          .replace(
            "#include <metalnessmap_fragment>",
            `
      #include <metalnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.135,wet*(.38+mask.b*.56));
      `,
          );
      if (reflect)
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `
     vec3 eye=normalize(vViewPosition);
     vec3 direction=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
     float fresnel=pow(1.-clamp(dot(eye,normal),0.,1.),4.);
     float strength=${glass ? "(.32+.44*fresnel)" : "(.075+.24*fresnel+.09*wet)*(1.-soil)"};
     outgoingLight=mix(outgoingLight,textureCube(localSky,direction).rgb,reflection*strength);
     #include <opaque_fragment>`,
        );
    };
  }
  const sand = new T.Color(1.45, 1.6, 1.82),
    mud = new T.Color(0.66, 0.62, 0.6),
    earth = new T.Color(1, 1, 1);
  return {
    sync(distance, dt) {
      links();
      flex.forEach((f) => f());
      wet.value = Math.max(0, wet.value - dt * 0.034);
      for (const [i, w] of veh.wheels.entries()) {
        if (!w.contact) continue;
        const wash = w.water > 0.14,
          dirty = w.surf === MUD,
          loose = [DIRT, SAND, GRAVEL].includes(w.surf);
        if (wash) wet.value = 1;
        dust.value = T.MathUtils.clamp(dust.value + distance * (wash ? -0.016 : loose ? 0.0007 : 0), 0, 1);
        spray.value.setComponent(
          i,
          T.MathUtils.clamp(spray.value.getComponent(i) + distance * (wash ? -0.023 : dirty ? 0.009 : 0), 0, 0.8),
        );
        if (!wash) soilTint.value.lerp(dirty ? mud : w.surf === SAND ? sand : earth, Math.min(1, distance * 0.013));
      }
    },
    view(renderer, scene, camera, quality) {
      const center = body.position,
        d = camera.position.distanceTo(center);
      levels.choose(d, quality);
      if (quality === "low" || d > 14) {
        reflection.value = 0;
        return;
      }
      reflection.value = faces >= 6 ? 1 : 0;
      if (frame++ % (quality === "high" ? 4 : 8) || (faces >= 6 && faces % 6 === 0 && origin.distanceToSquared(center) < 4)) return;
      if (faces % 6 === 0) origin.copy(center);
      cube.position.copy(origin);
      cube.position.y += 0.7;
      if (cube.coordinateSystem !== renderer.coordinateSystem) {
        cube.coordinateSystem = renderer.coordinateSystem;
        cube.updateCoordinateSystem();
      }
      cube.updateMatrixWorld(true);
      const previous = renderer.getRenderTarget(),
        visible = root.visible,
        auto = renderer.shadowMap.autoUpdate;
      try {
        root.visible = false;
        renderer.shadowMap.autoUpdate = false;
        renderer.setRenderTarget(target, faces % 6);
        renderer.render(scene, cube.children[faces % 6]);
        faces++;
      } finally {
        renderer.setRenderTarget(previous);
        renderer.shadowMap.autoUpdate = auto;
        root.visible = visible;
      }
    },
    dispose() {
      target.dispose();
      levels.dispose();
    },
  };
}
