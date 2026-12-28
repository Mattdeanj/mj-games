// The greens of a real wood (1 on High, 0 otherwise): leaves and grass reflect nearly as much red as green and very little
// blue, so sunlit foliage is olive, not emerald. Takes a colour that is green and moves it there; leaves the rest alone.
export const NATURAL = { value: 0 };
export const NATURAL_GLSL = "uniform float uNatural;\nvec3 rhNatural(vec3 c){ float k = smoothstep(0.02, 0.3, (c.g - max(c.r, c.b)) / max(c.g, 0.001)) * uNatural; return mix(c, c.g * vec3(0.76, 0.96, 0.34), k * 0.68); }\n";
