// Sky Courier 3D — a tiny seeded random generator (mulberry32).
// The same seed always grows the same terrain, clouds and ring layout,
// so a screenshot run with ?seed=N is reproducible.

/**
 * Build a generator from an integer seed.
 * @param {number} seed any integer; 0 is replaced with a fixed default.
 * @returns {() => number} a function answering a float in [0, 1).
 */
export function createRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pick a value in [min, max) from a generator.
 * @param {() => number} rng a generator from createRandom.
 * @param {number} min lower bound, inclusive.
 * @param {number} max upper bound, exclusive.
 * @returns {number} the picked value.
 */
export function pickRange(rng, min, max) {
  return min + rng() * (max - min);
}

/**
 * Pick an integer in [min, max] from a generator.
 * @param {() => number} rng a generator from createRandom.
 * @param {number} min lower bound, inclusive.
 * @param {number} max upper bound, inclusive.
 * @returns {number} the picked integer.
 */
export function pickInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}
