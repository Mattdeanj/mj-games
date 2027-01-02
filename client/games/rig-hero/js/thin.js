import * as THREE from "../vendor/three.module.min.js";
// Puts a plant's far shape behind its near one in the same buffers, so that the near mesh can throw the far shape's shadow:
// `userData.thin` is where it starts and how long it is, and the mesh draws the near part until told otherwise.
export function withThin(near, far) {
  const n = near.attributes.position.count, m = far.attributes.position.count, a = near.index, b = far.index, big = n + m > 65535, i = new (big ? Uint32Array : Uint16Array)(a.count + b.count);
  i.set(a.array); for (let k = 0; k < b.count; k++) i[a.count + k] = b.array[k] + n;
  for (const key of Object.keys(near.attributes)) {
    const p = near.attributes[key], q = far.attributes[key], s = p.itemSize, T = p.array.constructor, all = new T((n + m) * s); all.set(p.array); all.set(q.array, n * s); near.setAttribute(key, new THREE.BufferAttribute(all, s, p.normalized));
  }
  near.setIndex(new THREE.BufferAttribute(i, 1)); near.setDrawRange(0, a.count); near.userData.thin = [a.count, b.count]; return near;
}
