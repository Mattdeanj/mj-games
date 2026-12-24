// Aired-down tyres look aired down: the bottom of each tyre flattens onto the ground and the sidewall bulges above the
// flat, by the amount the physics lowers the rig (Vehicle.squash). The wheel still turns: the squash is done where the
// tyre is drawn, in the frame of the hub, so the flat stays at the bottom.
import * as THREE from "../vendor/three.module.min.js";

export function tyreSquash({ veh, wheels }) {
  const parts = [];
  for (const W of wheels) W.g.traverse((o) => {
    if (!o.isMesh || !o.material || !o.material.isMeshStandardMaterial) return;   // every part of the wheel: lettering and lugs flatten with the rubber
    const src = o.material, m = src.clone(), prev = src.onBeforeCompile, key = src.customProgramCacheKey ? src.customProgramCacheKey.bind(src) : () => "";
    const u = { in: { value: new THREE.Matrix4() }, out: { value: new THREE.Matrix4() }, t: { value: new THREE.Vector3() } };
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(m, sh, r);
      sh.uniforms.uTyreIn = u.in; sh.uniforms.uTyreOut = u.out; sh.uniforms.uTyre = u.t;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform mat4 uTyreIn;\nuniform mat4 uTyreOut;\nuniform vec3 uTyre;")
        .replace("#include <project_vertex>", `{ vec3 tl = (uTyreIn * vec4(transformed, 1.0)).xyz;
          float td = uTyre.x - tl.y;                                  // how far below the flat this point would be
          tl.x *= 1.0 + uTyre.z * smoothstep(-uTyre.y, 0.0, td);      // the sidewall bulges out above the flat
          if (td > 0.0) tl.y = uTyre.x;
          transformed = (uTyreOut * vec4(tl, 1.0)).xyz; }
        #include <project_vertex>`);
    };
    m.customProgramCacheKey = () => key() + "|tyre";
    o.material = m; parts.push({ o, u, g: W.g });
  });
  const gi = new THREE.Matrix4();
  return {
    update() {
      const sq = veh.squash || 0;
      for (const p of parts) {
        p.g.updateWorldMatrix(true, false); p.o.updateWorldMatrix(true, false);
        gi.copy(p.g.matrixWorld).invert(); p.u.in.value.multiplyMatrices(gi, p.o.matrixWorld); p.u.out.value.copy(p.u.in.value).invert();
        p.u.t.value.set(-(veh.r - sq), veh.r * 0.3, sq > 0 ? Math.min(0.16, sq / (veh.r * 0.44) * 0.9) : 0);
      }
    },
  };
}
