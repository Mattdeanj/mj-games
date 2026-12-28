// Chance that comes out the same every time, for the checks.
export const rnd = seed => { let s = (Math.floor(seed) * 48271 + 11) % 2147483647 || 1; for (let i = 0; i < 4; i++) s = s * 16807 % 2147483647; return () => (s = s * 16807 % 2147483647) / 2147483647; };
export const bell = r => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r());
