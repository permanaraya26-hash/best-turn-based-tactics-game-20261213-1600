// Deterministic seeded random so battles, screenshots and bot sims reproduce.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
export function rngInt(rng, n) { return Math.floor(rng() * n); }
export function pick(rng, arr) { return arr[rngInt(rng, arr.length)]; }
