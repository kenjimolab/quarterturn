// Seeded randomness: one small generator and smooth value noise built on it, so a seed always gives
// the same cube and the screenshots never change.

/** mulberry32: a small, fast, well mixed 32-bit generator returning [0, 1). */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, y, seed) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t) => t * t * (3 - 2 * t);

/** Smooth noise over the plane, in [0, 1], taking `scale` grid cells per unit. */
export function createNoise(seed) {
  return function noise(x, y) {
    const xf = Math.floor(x);
    const yf = Math.floor(y);
    const tx = smooth(x - xf);
    const ty = smooth(y - yf);
    const a = hash2(xf, yf, seed);
    const b = hash2(xf + 1, yf, seed);
    const c = hash2(xf, yf + 1, seed);
    const d = hash2(xf + 1, yf + 1, seed);
    const top = a + (b - a) * tx;
    const bottom = c + (d - c) * tx;
    return top + (bottom - top) * ty;
  };
}
