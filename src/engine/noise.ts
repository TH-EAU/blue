export function noise2d(x: number, y: number, seed: number): number {
  let h = seed ^ (x * 374761393) ^ (y * 668265263);
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) & 0xffff) / 0xffff;
}

export function smoothNoise(
  x: number,
  y: number,
  scale: number,
  seed: number,
): number {
  const fx = x / scale;
  const fy = y / scale;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const smooth = (t: number) => (3 - 2 * t) * t * t;
  const sx = smooth(tx);
  const sy = smooth(ty);
  const a = noise2d(ix, iy, seed);
  const b = noise2d(ix + 1, iy, seed);
  const c = noise2d(ix, iy + 1, seed);
  const d = noise2d(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (d - b - c + a) * sx * sy;
}

export function fbm(x: number, y: number, seed: number): number {
  let value = 0;
  let amplitude = 1;
  let total = 0;
  let scale = 45;
  for (let i = 0; i < 6; i++) {
    value += smoothNoise(x, y, scale, seed + i * 137) * amplitude;
    total += amplitude;
    amplitude *= 0.5;
    scale *= 0.5;
  }
  return value / total;
}
