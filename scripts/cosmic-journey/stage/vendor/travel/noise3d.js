/**
 * A tiling 3-D noise volume, baked once on the CPU and bound as a sampler3D,
 * so a volumetric style pays one texture fetch per step instead of dozens of
 * hashes. Two octaves of smooth value noise on wrapping lattices; R8.
 */
import { seededRandom } from "./physics.js";

export function bakeNoiseVolume(size = 64, seed = 7) {
  const rand = seededRandom(seed);
  const octaves = [
    { cells: 8, weight: 0.62 },
    { cells: 16, weight: 0.28 },
    { cells: 32, weight: 0.10 },
  ].map(o => {
    const lattice = new Float32Array(o.cells ** 3);
    for (let i = 0; i < lattice.length; i += 1) lattice[i] = rand();
    return { ...o, lattice };
  });
  const smooth = t => t * t * (3 - 2 * t);
  const data = new Uint8Array(size ** 3);
  let index = 0;
  for (let z = 0; z < size; z += 1) {
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        let v = 0;
        for (const { cells, weight, lattice } of octaves) {
          const fx = (x / size) * cells;
          const fy = (y / size) * cells;
          const fz = (z / size) * cells;
          const ix = Math.floor(fx);
          const iy = Math.floor(fy);
          const iz = Math.floor(fz);
          const tx = smooth(fx - ix);
          const ty = smooth(fy - iy);
          const tz = smooth(fz - iz);
          const at = (a, b, c) => lattice[((a % cells) + cells) % cells + cells * ((((b % cells) + cells) % cells) + cells * (((c % cells) + cells) % cells))];
          const lerp = (a, b, t) => a + (b - a) * t;
          const n = lerp(
            lerp(lerp(at(ix, iy, iz), at(ix + 1, iy, iz), tx), lerp(at(ix, iy + 1, iz), at(ix + 1, iy + 1, iz), tx), ty),
            lerp(lerp(at(ix, iy, iz + 1), at(ix + 1, iy, iz + 1), tx), lerp(at(ix, iy + 1, iz + 1), at(ix + 1, iy + 1, iz + 1), tx), ty),
            tz,
          );
          v += weight * n;
        }
        data[index] = Math.round(Math.min(1, Math.max(0, v)) * 255);
        index += 1;
      }
    }
  }
  return { size, data };
}
