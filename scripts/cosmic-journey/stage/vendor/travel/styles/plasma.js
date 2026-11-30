/**
 * 02 Photon fog and 03 Last light — one shader, two epochs of the same plasma.
 *
 * Before recombination the universe is a glowing photon–baryon fog: light is
 * scattered after a short mean free path (1/κ), so you see only a few shells
 * deep. Inside it, overdensities ring with sound: spherical shells expanding
 * at c/√3 (baryon acoustic oscillations), each around a dark-matter knot that
 * feels no pressure and stays put. The knots sit in potential wells, so their
 * light arrives cooler; the compressed shells are hotter.
 *
 * Last light (380,000 years) is the same fog with κ falling by orders of
 * magnitude. The structure you fly through gives way to a FIXED mottled
 * sphere at infinity (the last-scattering surface), still 3,000 K bright —
 * and only as expansion cools it does the sky redden and go dark: the dark
 * ages begin.
 *
 * Exaggerations, stated: real temperature contrasts are ~1e-5 (here ~0.1);
 * the shells' growth is sped up by ~1e12; a visible shell is a visualisation,
 * since inside a thick fog you would see none of it.
 *
 * Scene units: the light speed is LIGHT units per second, so the ship's speed
 * (β·LIGHT) and the sound speed (LIGHT/√3) share one scale.
 */
import { bakeNoiseVolume } from "../noise3d.js";
import { luminance, meanShipLuminance, radianceRGB } from "../physics.js";

export const PLASMA = Object.freeze({
  /** Light speed in scene units per second. */
  LIGHT: 12,
  /** Sound speed in the photon–baryon fluid: c/√3. */
  SOUND: 12 / Math.sqrt(3),
  /** Lattice of shell centres, scene units. */
  CELL: 90,
  /** Shell centres are jittered by at most this fraction of a cell... */
  JITTER: 0.15,
});
/** ...so a shell may grow to this radius without crossing the 8-corner search (1 − 2·jitter). */
const R_MAX = PLASMA.CELL * (1 - 2 * PLASMA.JITTER) * 0.97;
const PERIOD = R_MAX / PLASMA.SOUND;

const SHADER = /* glsl */ `
uniform float s_kappa;     // extinction per scene unit (1 / mean free path)
uniform float s_T;         // plasma temperature, K
uniform float s_travel;    // how far the ship has flown, scene units
uniform float s_shell;     // shell contrast
uniform float s_far;       // contrast of the far last-scattering sphere
uniform float s_gamma;     // ship's Lorentz factor, for the contraction of the fog along the flight
uniform float s_structure; // how strongly a unit of path through a shell shows (a visualisation weight)
uniform sampler3D s_noise; // tiling noise volume (noise3d.js)
const float CELL = ${PLASMA.CELL.toFixed(4)};
const float JIT = ${PLASMA.JITTER.toFixed(4)};
const float RMAX = ${R_MAX.toFixed(4)};
const float PERIOD = ${PERIOD.toFixed(4)};
vec3 pl_hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float pl_hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float pl_noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(pl_hash(i), pl_hash(i + vec3(1,0,0)), f.x), mix(pl_hash(i + vec3(0,1,0)), pl_hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(pl_hash(i + vec3(0,0,1)), pl_hash(i + vec3(1,0,1)), f.x), mix(pl_hash(i + vec3(0,1,1)), pl_hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float pl_fbm(vec3 x) { return 0.5 * pl_noise(x) + 0.25 * pl_noise(x * 2.03) + 0.125 * pl_noise(x * 4.07) + 0.0625 * pl_noise(x * 8.11); }

// Length of the ray inside a ball of radius R around c, clipped to [t0, t1].
float pl_ball(vec3 oc, vec3 dir, float R, float t0, float t1) {
  float tc = dot(oc, dir);
  float b2 = dot(oc, oc) - tc * tc;
  float h2 = R * R - b2;
  if (h2 <= 0.0) return 0.0;
  float h = sqrt(h2);
  return max(0.0, min(t1, tc + h) - max(t0, tc - h));
}

vec3 travelSky(vec3 ro, vec3 rd) {
  float thp = atan(length(rd.xy), -rd.z);
  float D = dopplerShip(thp, uPhi);
  // What the ship sees along rd left the fog along the ABERRATED rest-frame
  // direction (as for the stars): a moving sphere still looks round. Light-travel
  // delay across the fog is ignored.
  vec3 o = ro + vec3(0.0, 0.0, -s_travel);
  vec3 dir = restDirection(rd, uPhi);
  float maxDist = min(3.2 / max(s_kappa, 1e-6), 300.0);
  float transEnd = exp(-s_kappa * maxDist);
  // The contrasts are small, so B(T(1+δ)) = B(T) + δ·T·dB/dT to first order.
  vec3 B0 = bb(D * s_T);
  vec3 dB = (bb(D * s_T * 1.06) - bb(D * s_T * 0.94)) / 0.12;
  // Cap the BRIGHTNESS contrast: below ~1,000 K brightness rises so steeply with
  // temperature (Wien) that the exaggerated contrasts would punch black holes.
  float y0 = max(dot(B0, vec3(0.2126, 0.7152, 0.0722)), 1e-30);
  float slope = dot(dB, vec3(0.2126, 0.7152, 0.0722)) / y0;
  float gain = min(1.0, 3.0 / max(slope, 1e-3));
  float acc0 = 1.0 - transEnd;   // a uniform fog's own glow, in closed form
  float acc1 = 0.0;

  if (s_shell > 1e-4) {
    // Shells, EXACTLY: walk the lattice cells the ray crosses; in each, add the
    // chord through the shells of its 8 corners, clipped to the cell's piece of
    // the ray (the pieces partition the ray, so nothing is counted twice). A
    // grazing ray runs a long chord — the bright rims of a thin shell.
    vec3 cell = floor(o / CELL);
    vec3 stp = sign(dir);
    vec3 inv = 1.0 / max(abs(dir), vec3(1e-6));
    vec3 tNext = ((cell + max(stp, 0.0)) * CELL - o) * stp * inv;
    vec3 tDelta = CELL * inv;
    float t0 = 0.0;
    for (int it = 0; it < 14; it++) {
      float t1 = min(min(min(tNext.x, tNext.y), tNext.z), maxDist);
      float att = exp(-s_kappa * 0.5 * (t0 + t1));
      for (int i = 0; i < 8; i++) {
        vec3 k = cell + vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1));
        vec3 h = pl_hash3(k);
        if (h.y > 0.38) continue;   // a third of the lattice rings: distinct shells, not a wash
        vec3 c = (k + (h - 0.5) * 2.0 * JIT) * CELL;
        vec3 oc = c - o;
        float r = RMAX * fract(uTime / PERIOD + h.x * 7.13);
        float fade = smoothstep(0.0, 0.12 * RMAX, r) * (1.0 - smoothstep(0.7 * RMAX, RMAX, r)) * (1.15 - 0.6 * r / RMAX);
        // a soft-edged shell: two nested annuli (inner sharp, outer half-weight)
        float shellLen = pl_ball(oc, dir, r + 1.0, t0, t1) - pl_ball(oc, dir, max(r - 1.0, 0.0), t0, t1)
          + 0.5 * (pl_ball(oc, dir, r + 2.4, t0, t1) - pl_ball(oc, dir, max(r - 2.4, 0.0), t0, t1));
        float knotLen = pl_ball(oc, dir, 4.0, t0, t1);
        acc1 += att * s_structure * s_shell * (fade * shellLen - 1.1 * knotLen);
      }
      if (t1 >= maxDist) break;
      t0 = t1;
      if (tNext.x <= tNext.y && tNext.x <= tNext.z) { cell.x += stp.x; tNext.x += tDelta.x; }
      else if (tNext.y <= tNext.z) { cell.y += stp.y; tNext.y += tDelta.y; }
      else { cell.z += stp.z; tNext.z += tDelta.z; }
    }
    // turbulence: a few looks into the noise volume, weighted by the fog
    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    float tr = 1.0;
    for (int i = 0; i < 8; i++) {
      float u0 = (float(i) + jitter) / 8.0, u1 = (float(i) + 1.0 + jitter) / 8.0;
      float s0 = maxDist * u0 * u0, ds = maxDist * (u1 * u1 - u0 * u0);
      float w = tr * (1.0 - exp(-s_kappa * ds));
      acc1 += w * 0.28 * s_shell * (texture(s_noise, (o + dir * s0) * (1.0 / 160.0)).r - 0.5);
      tr *= exp(-s_kappa * ds);
    }
  }
  float trans = transEnd;
  // what lies beyond the fog: the last-scattering sphere, at infinity, no parallax
  vec3 rest = restDirection(rd, uPhi);
  float far = s_far * (pl_fbm(rest * 3.1) - 0.47) + 0.4 * s_far * (pl_fbm(rest * 9.0) - 0.47);
  vec3 fog = max(B0 * acc0 + dB * gain * acc1, 0.05 * B0 * acc0);
  return fog + trans * max(B0 + dB * gain * far, 0.05 * B0);
}`;

/**
 * Partial eye adaptation to the whole (speed-boosted) glowing sky: brighter
 * plasma still reads brighter, and a cooling sky still goes dark.
 */
function plasmaExposure(phi, T) {
  // Adapt between the average and the (boosted) forward sky, so the bright
  // centre does not clip and flatten the structure.
  const mean = meanShipLuminance(phi, T);
  const forward = luminance(radianceRGB(Math.exp(phi) * T));
  const scene = Math.sqrt(Math.max(mean, 1e-30) * Math.max(forward, 1e-30));
  const yRef = luminance(radianceRGB(4000));
  return 0.5 / (Math.pow(scene, 0.8) * Math.pow(yRef, 0.2));
}

function plasmaFrame(state, { kappa, T, shell, far }) {
  const gamma = Math.cosh(state.phi);
  const beta = Math.tanh(state.phi);
  return {
    exposure: plasmaExposure(state.phi, T),
    uniforms: {
      s_kappa: ["1f", kappa],
      s_T: ["1f", T],
      s_travel: ["1f", (state.time * beta * PLASMA.LIGHT) % (PLASMA.CELL * 1000)],
      s_shell: ["1f", shell],
      s_far: ["1f", far],
      s_gamma: ["1f", gamma],
      s_structure: ["1f", 0.026],
    },
    readout: { plasmaT: T, meanFreePath: 1 / kappa },
  };
}

export const photonFog = {
  id: "photon-fog",
  number: "02",
  title: "Photon fog",
  titleZh: "光子海",
  defaults: { phi: Math.atanh(0.3), tbg: 4000 },
  skyScale: 0.5,
  textures: [{ name: "s_noise", generate: () => noiseVolume() }],
  sky: SHADER,
  frame(state) {
    return plasmaFrame(state, { kappa: 1 / 120, T: state.tbg, shell: 0.6, far: 0.1 });
  },
};

/**
 * Recombination as a ride: `progress` 0 → 1 runs fog → transparent → dark.
 * κ falls ~4000× across 0.08–0.5 while the plasma is still ~3,000 K; then the
 * free light cools with expansion to ~600 K, where it no longer shows.
 */
export function lastLightEpoch(progress) {
  const p = Math.min(1, Math.max(0, progress));
  const clear = smooth(0.08, 0.5, p);
  const cool = smooth(0.48, 1.0, p);
  return {
    kappa: (1 / 50) * Math.exp(-8.3 * clear),
    T: 3300 * (1 - 0.82 * cool),
  };
}
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const lastLight = {
  id: "last-light",
  number: "03",
  title: "Last light",
  titleZh: "最后之光",
  defaults: { phi: Math.atanh(0.3), tbg: 3300 },
  /** One pass of the epoch takes this long in the lab's loop and in a door ride. */
  rideSeconds: 11,
  skyScale: 0.5,
  textures: [{ name: "s_noise", generate: () => noiseVolume() }],
  sky: SHADER,
  frame(state) {
    const { kappa, T } = lastLightEpoch(state.progress ?? 0);
    return plasmaFrame(state, { kappa, T, shell: 0.36 * Math.min(1, kappa * 50), far: 0.13 });
  },
};

let cachedNoise = null;
function noiseVolume() {
  if (!cachedNoise) cachedNoise = bakeNoiseVolume(64, 11);
  return cachedNoise;
}
