// Small things the Coppersmith's files share.
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const GRABS_AT = 4.2;      // m from the middle of him to the nearest steel of a rig he can take hold of
