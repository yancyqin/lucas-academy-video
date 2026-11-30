/**
 * 05 Cosmic web — flying along the filaments that dark matter built.
 *
 * Dark matter (about 85% of all matter) pulls gas into walls, filaments and
 * knots. A Voronoi foam is the classic model of that geometry: matter drains
 * from the voids onto the cell walls, along the walls onto the edges where
 * three cells meet (filaments), and along those into the corners (clusters).
 * Gas falling onto the knots is shock-heated, so filaments glow cool and the
 * knots hot — the false colours every simulation picture uses. Galaxies sit
 * along the filaments like beads.
 *
 * Exaggerations, stated: dark matter is invisible (shown here as a faint
 * violet scaffold, as visualisations do), and the gas is far brighter than
 * it would look to an eye.
 */
import { seededRandom } from "../physics.js";

const SIZE = 112;          // voxels per side of the tiling density volume
const SEEDS = 26;         // Voronoi cells per tile
const TILE = 700;         // scene units per tile
const GALAXIES = 7000;

let cachedVolume = null;
let cachedSeeds = null;
function seeds() {
  if (cachedSeeds) return cachedSeeds;
  const rand = seededRandom(5150);
  cachedSeeds = Array.from({ length: SEEDS }, () => [rand(), rand(), rand()]);
  return cachedSeeds;
}

/** Distances to the nearest four seeds, periodic (minimum image). */
function nearest4(x, y, z, pts) {
  let a = 9, b = 9, c = 9, d = 9;
  for (const p of pts) {
    let dx = Math.abs(x - p[0]); dx = Math.min(dx, 1 - dx);
    let dy = Math.abs(y - p[1]); dy = Math.min(dy, 1 - dy);
    let dz = Math.abs(z - p[2]); dz = Math.min(dz, 1 - dz);
    const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (r < a) { d = c; c = b; b = a; a = r; }
    else if (r < b) { d = c; c = b; b = r; }
    else if (r < c) { d = c; c = r; }
    else if (r < d) { d = r; }
  }
  return [a, b, c, d];
}

/** Matter density of the foam at a point of the unit tile, 0 … ~1. */
export function webDensity(x, y, z) {
  const [f1, f2, f3, f4] = nearest4(x, y, z, seeds());
  const wall = Math.exp(-Math.pow((f2 - f1) / 0.008, 2));
  const fil = Math.exp(-Math.pow((f3 - f1) / 0.014, 2));
  const knot = Math.exp(-Math.pow((f4 - f1) / 0.032, 2));
  return Math.min(1, 0.025 * wall + 0.6 * fil + 1.6 * knot);
}

function volume() {
  if (cachedVolume) return cachedVolume;
  const data = new Uint8Array(SIZE ** 3);
  let i = 0;
  for (let z = 0; z < SIZE; z += 1) {
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        // stored as √density so faint walls keep some precision in 8 bits
        data[i] = Math.round(Math.sqrt(webDensity((x + 0.5) / SIZE, (y + 0.5) / SIZE, (z + 0.5) / SIZE)) * 255);
        i += 1;
      }
    }
  }
  cachedVolume = { size: SIZE, data, mipmaps: true };
  return cachedVolume;
}

/** Galaxies scattered where the density is high (rejection sampling). */
function galaxyData() {
  const rand = seededRandom(808);
  const out = new Float32Array(GALAXIES * 5);
  let n = 0;
  while (n < GALAXIES) {
    const x = rand(), y = rand(), z = rand();
    const d = webDensity(x, y, z);
    if (rand() > d * 1.2) continue;
    const T = 3500 + 5500 * rand();               // integrated starlight, red to blue galaxies
    out.set([x, y, z, T, 0.4 + 2.2 * Math.pow(rand(), 3)], n * 5);
    n += 1;
  }
  return out;
}

export const cosmicWeb = {
  id: "cosmic-web",
  number: "05",
  title: "Cosmic web",
  titleZh: "宇宙网",
  defaults: { phi: Math.atanh(0.5), tbg: 2.725 * 3 },
  skyScale: 0.5,
  textures: [{ name: "s_web", generate: volume }],
  sky: /* glsl */ `
uniform sampler3D s_web;
uniform float s_travel;
const float CW_TILE = ${TILE.toFixed(1)};
vec3 travelSky(vec3 ro, vec3 rd) {
  vec3 o = (ro + vec3(0.0, 0.0, -s_travel)) / CW_TILE;
  rd = restDirection(rd, uPhi);         // aberration, as for the stars
  const int N = 44;
  float maxDist = 1.6;                                   // in tiles
  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  vec3 gas = vec3(0.0), dm = vec3(0.0);
  for (int i = 0; i < N; i++) {
    float u0 = (float(i) + jitter) / float(N), u1 = (float(i) + 1.0 + jitter) / float(N);
    float s = maxDist * u0 * u0, ds = maxDist * (u1 * u1 - u0 * u0);
    vec3 p = o + rd * s;
    float rho = texture(s_web, p).r; rho *= rho;
    float scaffold = textureLod(s_web, p, 2.5).r;
    float fade = exp(-3.0 * s);
    // cool filament gas -> hot shocked knots (simulation false colour)
    vec3 cool = vec3(0.25, 0.48, 1.0), hot = vec3(1.0, 0.72, 0.32);
    vec3 col = mix(cool, hot, smoothstep(0.35, 0.85, rho));
    gas += col * rho * ds * fade * 4.2;
    dm += vec3(0.42, 0.22, 0.85) * scaffold * scaffold * ds * fade * 0.14;
  }
  return gas + dm + vec3(0.002, 0.002, 0.004);
}`,
  points: {
    count: GALAXIES,
    stride: 5,
    attributes: [["aPos", 3, 0], ["aT", 1, 3], ["aLum", 1, 4]],
    data: null,
    glsl: /* glsl */ `
uniform float s_travel;
bool travelPoint(out vec3 dirShip, out vec3 energy) {
  const float TILE = ${TILE.toFixed(1)};
  vec3 cam = vec3(0.0, 0.0, -s_travel);
  vec3 rel = mod(aPos * TILE - cam + 0.5 * TILE, TILE) - 0.5 * TILE;   // nearest copy of the tile
  float d = length(rel);
  if (d < 6.0) return false;
  dirShip = rel / d;
  float fade = 1.0 - smoothstep(0.35 * TILE, 0.5 * TILE, d);
  energy = aLum * fade * 9000.0 / (d * d) * bb(aT) / max(dot(bb(aT), vec3(0.2126, 0.7152, 0.0722)), 1e-6);
  return true;
}`,
  },
  pointData() {
    if (!this.points.data) this.points.data = galaxyData();
    return this.points.data;
  },
  frame(state) {
    return {
      exposure: 1.0,
      uniforms: { s_travel: ["1f", (state.time * 55 * (0.3 + Math.tanh(state.phi))) % (TILE * 100)] },
      readout: {},
    };
  },
};
