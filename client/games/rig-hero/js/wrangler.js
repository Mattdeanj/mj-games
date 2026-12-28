import * as T from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/GLTFLoader.js";
import { slideSeat } from "./driver.js";
import { MUD, DIRT, SAND, GRAVEL } from "./surfaces.js";

// Keep the existing nodes, material uniforms, equipment and wheel poses alive.
// Only exchange geometry, using the authored body and shared wheel as templates.
function detailLevels(id, root, shell, wheels) {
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
    const url = new URL("../models/" + id + "-" + level + ".glb", import.meta.url);
    const [{ MeshoptDecoder }, res] = await Promise.all([
      import("../vendor/meshopt_decoder.module.js"),
      fetch(url, { signal: abort.signal }),
    ]);
    if (!res.ok) throw Error(String(res.status));
    const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await res.arrayBuffer(), "");
    slideSeat(id, scene.getObjectByName("Body"));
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
      // (Low graphics: the lighter model made for a rig seen from farther off, at any distance)
      goal = d > 32 ? "distant" : d > 14 || quality === "low" ? "far" : d < 6.25 ? "close" : "drive";
      if (!cache.has(goal)) {
        if (!requested.has(goal))
          load(goal).catch((e) => {
            if (!abort.signal.aborted) console.warn("Rig detail unavailable", e);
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
function suspension(id, root, body, shocks, steel, veh, axles) {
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
  // The independent front case stays on the chassis. Each front hub has
  // separate half-shafts and upper and lower links. Rear axle is rigid.
  const independent = ["ford-bronco", "lexus-gx", "mercedes-g-class"].includes(id);
  if (independent) {
    axles[0].visible = false;
    const housing = new T.Mesh(new T.SphereGeometry(0.132, 20, 12), steel);
    housing.name = "Front differential";
    housing.position.set(0, veh.r - veh.cgH + 0.046, -veh.a);
    body.add(housing);
    for (const shock of shocks) {
      const collar = new T.Mesh(new T.CylinderGeometry(0.048, 0.048, 0.076, 16), steel);
      collar.position.y = 0.39;
      shock.add(collar);
    }
  }
  const rods = Array.from({ length: independent ? 12 : 6 }, (_, i) => {
    const r = i === 4 || i === 5 ? 0.042 : 0.024,
      m = new T.Mesh(new T.CylinderGeometry(r, r, 1, 12), steel);
    root.add(m);
    return m;
  });
  const a = new T.Vector3(),
    b = new T.Vector3(),
    up = new T.Vector3(0, 1, 0),
    p = [],
    _front = [];
  return () => {
    for (const [i, m] of rods.entries()) {
      const w = veh.wheels[i % 4];
      if (independent && (i < 2 || i >= 6)) {
        const front = veh.wheels[i % 2];
        const shaft = i >= 10;
        const high = i >= 8 && !shaft;
        const dy = shaft ? 0.046 : high ? 0.132 : -0.059;
        const offset = shaft || high ? 0 : i < 2 ? 0.195 : -0.195;
        veh.toWorld(shaft ? 0 : front.lx * (high ? 0.55 : 0.39), veh.r - veh.cgH + dy, front.lz + offset, p);
        b.set(front.cx, front.cy, front.cz).lerp(axles[0].position, 0.18);
        if (!shaft) b.addScaledVector(up.set(veh.m[3], veh.m[4], veh.m[5]), dy);
        up.set(0, 1, 0);
      } else if (i < 4) {
        veh.toWorld(w.lx * 0.59, veh.hBelly - veh.cgH + 0.085, w.lz * 0.54, p);
        b.set(w.cx, w.cy, w.cz).lerp(axles[i >> 1].position, 0.32);
      } else {
        veh.toWorld(0, veh.hBelly - veh.cgH + 0.144, 0, p);
        if (independent && i === 4) {
          veh.toWorld(0, veh.r - veh.cgH + 0.046, -veh.a, _front);
          b.fromArray(_front);
        } else b.copy(axles[i - 4].position);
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
function tire(id, wheel, veh, i) {
  const axis = wheel.spin.children[0];
  const mesh = axis.children.find((o) => o.material.name === "Rubber");
  const base = mesh.material,
    m = (mesh.material = base.clone()),
    squash = { value: 0 },
    surface = { value: new T.Vector3(0, 1, 0) };
  m.customProgramCacheKey = () => id + "-flex";
  m.onBeforeCompile = (shader) => {
    base.onBeforeCompile(shader);
    shader.uniforms.roadWheel = { value: 1 };
    shader.uniforms.flex = squash;
    shader.uniforms.patchNormal = surface;
    shader.vertexShader =
      "uniform vec3 patchNormal; uniform float flex;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
    #include <begin_vertex>
    vec2 vertical=normalize(vec2(dot(modelMatrix[1].xyz,patchNormal),dot(modelMatrix[2].xyz,patchNormal))+vec2(1.e-7));
    float depth=-dot(position.yz,vertical);
    float patchWeight=smoothstep(${id === "suzuki-jimny" ? ".155,.308" : ["lexus-gx", "mercedes-g-class"].includes(id) ? ".18,.37" : ".18,.395"},depth);
    transformed.yz+=vertical*patchWeight*flex;
    transformed.x+=sign(position.x)*patchWeight*flex*.6;`,
      );
  };
  return () => {
    const wh = veh.wheels[i];
    surface.value.set(wh.nx, wh.ny, wh.nz);
    squash.value = wh.contact ? (wh.flat ? veh.r * 0.14 : 0.018 * Math.min(1, veh.air)) / axis.scale.x : 0;
  };
}
// A short-range contact shadow supplements the sun shadow on uneven ground.
// Each patch follows the sampled terrain tangent and disappears at wheel lift.
function contactShadows(root, veh) {
  const n = 64,
    alpha = new Uint8Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const d = (((x + 0.5) / n) * 2 - 1) ** 2 + (((y + 0.5) / n) * 2 - 1) ** 2;
      alpha[y * n + x] = Math.round(255 * Math.max(0, 1 - d) ** 3);
    }
  const pixels = new Uint8Array(n * n * 4).fill(255);
  alpha.forEach((v, i) => (pixels[i * 4 + 3] = v));
  const tex = new T.DataTexture(pixels, n, n);
  tex.magFilter = tex.minFilter = T.LinearFilter;
  tex.needsUpdate = true;
  const mat = new T.MeshBasicMaterial({
    map: tex,
    color: 0x110f0d,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  const geo = new T.PlaneGeometry(veh.r * 2.25, veh.r * 2.46).rotateX(-Math.PI / 2);
  const patches = veh.wheels.map(() => {
    const m = new T.Mesh(geo, mat);
    m.name = "Tyre contact";
    m.visible = false;
    root.add(m);
    return m;
  });
  const up = new T.Vector3(0, 1, 0),
    normal = new T.Vector3();
  return {
    sync() {
      for (const [i, w] of veh.wheels.entries()) {
        const m = patches[i];
        m.visible = w.contact && w.water < 0.06 && !w.board && w.ny > 0.33;
        if (!m.visible) continue;
        normal.set(w.nx, w.ny, w.nz).normalize();
        m.position.set(w.px, w.py, w.pz).addScaledVector(normal, 0.009 + (w.sink || 0));
        m.quaternion.setFromUnitVectors(up, normal);
      }
    },
    dispose() {
      tex.dispose();
      geo.dispose();
    },
  };
}
export function detailedRig(id, root, shell, wheels, shocks, axles, steel, veh, finishes, sprayMap) {
  const body = shell.parent,
    contact = contactShadows(root, veh);
  const levels = detailLevels(id, root, shell, wheels),
    links = suspension(id, root, body, shocks, steel, veh, axles);
  const flex = wheels.map((w, i) => tire(id, w, veh, i));
  // The HDR panorama supplies broad highlights. The local cube adds terrain color.
  finishes.get("Paint").envMapIntensity = 0.3;      // (the roof is painted, and flat: at 1.12 it went white wherever it caught the bright side of the picture)
  finishes.get("Glass").envMapIntensity = 1.05;
  finishes.get("Privacy").envMapIntensity = 0.84;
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
    m.customProgramCacheKey = () => id + "-" + key;
    m.onBeforeCompile = (shader) => {
      coat(shader);
      Object.assign(shader.uniforms, { wet, spray, soilTint, dust, localSky: { value: target.texture }, reflection });
      shader.fragmentShader =
        `#ifndef USE_NORMALMAP_OBJECTSPACE
    uniform mat3 normalMatrix;
    #endif
    uniform float wet,dust,reflection;
    uniform vec4 spray;
    uniform vec3 soilTint;
    uniform samplerCube localSky;
    ` + shader.fragmentShader;
      if (key === "Rubber") {
        // Only the rolling tyres collect a continuous band of mud. The spare
        // gets a lighter splash concentrated near its bottom edge.
        shader.uniforms.roadWheel = { value: 0 };
        shader.fragmentShader = "uniform float roadWheel;\n" + shader.fragmentShader;
      }
      if (glass && key !== "Crystal") {
        shader.uniforms.glassFilm = { value: sprayMap };
        shader.vertexShader =
          "varying vec3 paneCoord;\n" +
          shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n paneCoord=position;");
        shader.fragmentShader =
          "uniform sampler2D glassFilm; varying vec3 paneCoord;\n" +
          shader.fragmentShader
            .replace(
              "#include <color_fragment>",
              `
           #include <color_fragment>
           vec2 glassUV=vec2(paneCoord.x+paneCoord.z,paneCoord.y);
           vec3 film=texture2D(glassFilm,glassUV*1.75).rgb;
           float edge=1.-smoothstep(${id === "suzuki-jimny" ? "1.12,1.36" : "1.3,1.56"},paneCoord.y);
           float spatter=mix(spray.x+spray.z,spray.y+spray.w,smoothstep(-.4,.4,paneCoord.x));
           float residue=clamp(edge*spatter*max(0.,film.g-.19)*.57+dust*.055*film.b,0.,.54);
           diffuseColor.rgb=mix(diffuseColor.rgb,soilTint*vec3(.24,.121,.053),residue);
           diffuseColor.a=mix(diffuseColor.a,1.,residue);
         `,
            )
            .replace(
              "#include <roughnessmap_fragment>",
              `
           #include <roughnessmap_fragment>
           roughnessFactor+=residue*.62+wet*.18*smoothstep(.53,.82,film.g);
         `,
            );
      }
      if (!glass)
        shader.fragmentShader = shader.fragmentShader
          .replace("vec2 uvD=panelPos.zy+panelPos.x*vec2(.69,.05);", "vec2 uvD=panelPos.zy+panelPos.x*vec2(.48,.64);")
          .replace(
            "soil=min(.94,soil);",
            `
      vec2 localSpray=mix(spray.xz,spray.yw,smoothstep(-.2,.2,panelPos.x));
      vec2 delta=panelPos.zz-vec2(${(-veh.a).toFixed(4)},${veh.b.toFixed(4)})-.54*panelPos.y;
      float stain=dot(localSpray,exp(-delta*delta*3.1));
      soil=min(.94,soil+stain*heightFade*(mask.g+micro.g*.43)+dust*.22*mask.b);
      ${key === "Rubber" ? "soil*=mix(.09+.43*(1.-smoothstep(-.35,.18,panelPos.y)),1.,roadWheel);" : ""}
      float grain=texture2D(sprayMap,uvD*6.2).r-.5;
      diffuseColor.rgb*=1.+grain*.16;
      vec2 pores=texture2D(sprayMap,uvD*1.31).rb-.5;
      float damp=wet*smoothstep(.18,.78,mask.b+micro.g*.21);
      float flakes=smoothstep(.24,.49,grain)*(1.-soil);
      ${key === "Paint" ? "diffuseColor.rgb+=vec3(.036,.049,.028)*flakes;" : "diffuseColor.rgb*=1.+pores.y*.22;"}
    `,
          )
          .replace(
            "#include <normal_fragment_maps>",
            `
          #include <normal_fragment_maps>
          vec3 ripple=normalMatrix*vec3(pores,grain);
          normal=normalize(normal+(ripple-normal*dot(ripple,normal))*(1.-damp)*(${key === "Paint" ? ".018" : ".115"}+.096*soil));
          `,
          )
          .replace("sediment,soil", "sediment*soilTint*(1.-.42*wet),soil")
          .replace(
            "#include <metalnessmap_fragment>",
            `
      #include <metalnessmap_fragment>
      roughnessFactor=mix(clamp(roughnessFactor+.09*pores.y-.09*flakes,.11,1.),.13,damp*.87);
      `,
          );
      if (reflect)
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `
     vec3 eye=normalize(vViewPosition);
     vec3 direction=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
     float fresnel=pow(1.-clamp(dot(eye,normal),0.,1.),4.);
     float strength=${glass ? "(.23+.53*fresnel)" : "(.047+.27*fresnel+.12*wet)*(1.-soil)"};
     vec3 localLight=textureCube(localSky,direction).rgb;
     outgoingLight=mix(outgoingLight,localLight,reflection*strength);
     ${glass ? "diffuseColor.a=mix(diffuseColor.a,.97,fresnel);" : "outgoingLight+=vec3(.21,.23,.16)*flakes*(.16+fresnel);"}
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
      contact.sync();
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
      if (quality !== "medium" || d > 14) {      // (High draws one picture of the land for every rig: js/shine.js)
        reflection.value = 0;
        return;
      }
      reflection.value = faces >= 6 ? 1 : 0;
      if (frame++ % (4) || (faces >= 6 && faces % 6 === 0 && origin.distanceToSquared(center) < 4)) return;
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
      contact.dispose();
      levels.dispose();
    },
  };
}
