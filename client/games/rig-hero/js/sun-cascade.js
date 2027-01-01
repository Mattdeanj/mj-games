// Shadows as far as the eye follows them (High graphics only). The sun's one shadow picture covers a square 112 m across;
// past it nothing throws a shadow. Here the sun has three pictures, each four times as wide as the last and all centred
// on the rig: fine for what is under your wheels, coarse for the far side of the meadow.
//
// three.js gives a light one picture, so the second and third belong to two more lights that shine no light at all. The
// lighting code every material shares (THREE.ShaderChunk) is taught, once, what three shadow-casting suns mean: the first
// one lights, and reads its shade from whichever picture is the finest that holds the spot. With any other number of
// suns the shared code does what it always did, so Low and Medium, the garage and the arena's fill light are untouched.
import * as THREE from "../vendor/three.module.min.js";
import { POCKET } from "./quality.js";

const DOTS = POCKET ? 2048 : 4096;
const PARTS = [      // half: metres from the rig to the edge; every: frames between drawings (only the near one has moving wheels in it)
  { half: 30, size: DOTS, reach: 160, bias: -0.00025, normal: 0.035, every: 1 },
  { half: 120, size: DOTS, reach: 420, bias: -0.0002, normal: 0.14, every: 2 },
  { half: 480, size: DOTS, reach: 1100, bias: -0.0002, normal: 0.55, every: 5 },
];
export const FAR_SHADE = PARTS[2].half;

// A shadow picture is a depth written in four bytes, the finest first. With the coarsest first instead, a picture of two bytes a dot
// (half the memory) holds the same depth in 65,536 steps, and a picture of four still holds all of it. Every shader that writes or
// reads one shares this code, so it is turned round here, as the page loads, before any is made.
{
  const C = THREE.ShaderChunk, a = "return r * PackUpscale;", b = "return dot( v, UnpackFactors );";
  if (!C.packing.includes(a) || !C.packing.includes(b)) throw new Error("sun-cascade: this three.js keeps depth another way");
  C.packing = C.packing.replace(a, "return ( r * PackUpscale ).wzyx;").replace(b, "return dot( v.wzyx, UnpackFactors );");
}
let taught = false;
function teach() {
  if (taught) return; taught = true;
  const C = THREE.ShaderChunk, line = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*;/, re = "RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );";
  const src = C.lights_fragment_begin, at = src.indexOf("DirectionalLight directionalLight;"), m = line.exec(src), k = src.indexOf(re, at);
  if (at < 0 || !m || k < 0) throw new Error("sun-cascade: this three.js draws lights another way");
  C.lights_fragment_begin = src.slice(0, m.index)
    + "#if NUM_DIR_LIGHT_SHADOWS == 3\n#if UNROLLED_LOOP_INDEX == 0\nif ( directLight.visible && receiveShadow ) directLight.color *= rhSunShade();\n#endif\n#else\n" + m[0] + "\n#endif\n"
    + src.slice(m.index + m[0].length, k)
    + "#if NUM_DIR_LIGHT_SHADOWS != 3 || UNROLLED_LOOP_INDEX == 0 || UNROLLED_LOOP_INDEX > 2\n" + re + "\n#endif\n" + src.slice(k + re.length);
  // the finest picture that holds the spot, melting into the next one over the outer tenth
  const one = i => `getShadow( directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, directionalLightShadows[ ${i} ].shadowBias, directionalLightShadows[ ${i} ].shadowRadius, vDirectionalShadowCoord[ ${i} ] )`;
  C.shadowmap_pars_fragment += `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3 && ! defined( RH_SUN_SHADE )
#define RH_SUN_SHADE
float rhSunBox( vec4 c ) { vec2 q = abs( c.xy - 0.5 ) * 2.0; return max( q.x, q.y ); }
float rhSunShade() {
  float e0 = rhSunBox( vDirectionalShadowCoord[ 0 ] ), e1 = rhSunBox( vDirectionalShadowCoord[ 1 ] ), e2 = rhSunBox( vDirectionalShadowCoord[ 2 ] );
  if ( e0 < 0.98 ) { float s = ${one(0)}; return e0 > 0.88 ? mix( s, ${one(1)}, ( e0 - 0.88 ) * 10.0 ) : s; }
  if ( e1 < 0.98 ) { float s = ${one(1)}; return e1 > 0.88 ? mix( s, ${one(2)}, ( e1 - 0.88 ) * 10.0 ) : s; }
  if ( e2 < 0.98 ) return mix( ${one(2)}, 1.0, smoothstep( 0.8, 0.98, e2 ) );
  return 1.0;
}
#endif
`;
}

export class SunCascade {
  // sky: what buildSky gave (its sun lights the scene); the other two are added after it, and so come after it in the shaders
  constructor(scene, sky) {
    teach(); this.scene = scene; this.n = 0;
    this.lights = PARTS.map((P, i) => {
      const L = i ? new THREE.DirectionalLight(0x000000, 0) : sky.sun, S = L.shadow, c = S.camera;
      L.castShadow = true; S.mapSize.setScalar(P.size); S.bias = P.bias; S.normalBias = P.normal;
      c.left = c.bottom = -P.half; c.right = c.top = P.half; c.near = 5; c.far = P.reach * 2; c.updateProjectionMatrix();
      S.autoUpdate = false; S.needsUpdate = true; if (i) scene.add(L, L.target); return L;
    });
    this._p = new THREE.Vector3(); this.turn(sky.sunDir);
  }
  // The sun stands somewhere else (at the start, and when another time of day is picked): the next frames draw all three pictures again.
  turn(dir) {
    // the shadow camera's own right and up, to move it by whole dots of its picture: otherwise edges crawl as the rig drives
    this.n = 0; const z = this.z = dir.clone().normalize(), r = this.r = new THREE.Vector3(0, 1, 0).cross(z); if (r.lengthSq() < 1e-6) r.set(1, 0, 0); r.normalize(); this.u = z.clone().cross(r);
  }
  // Once a frame, after the sky has followed the rig.
  update(p) {
    const n = this.n++, P0 = this._p.set(p[0], p[1], p[2]), a = P0.dot(this.r), b = P0.dot(this.u), d = P0.dot(this.z);
    this.lights.forEach((L, i) => {
      const P = PARTS[i]; if (n > 2 && (n + i) % P.every) { if (!i) L.shadow.needsUpdate = true; return; }
      const dot = P.half * 2 / P.size, x = Math.round(a / dot) * dot, y = Math.round(b / dot) * dot;
      L.target.position.set(0, 0, 0).addScaledVector(this.r, x).addScaledVector(this.u, y).addScaledVector(this.z, d); L.position.copy(L.target.position).addScaledVector(this.z, P.reach);
      L.target.updateMatrixWorld(); L.updateMatrixWorld(); L.shadow.needsUpdate = true;
    });
  }
  dispose() { this.lights.forEach((L, i) => { if (!i) return; this.scene.remove(L, L.target); L.dispose(); }); }
}
