/**
 * 01 Starbow — the true optical appearance of near-light-speed flight.
 *
 * Every star is a blackbody point: aberration moves it, Doppler shifts its
 * temperature, its flux scales as D². The microwave background of the
 * current epoch (state.tbg) is a diffuse blackbody that is boosted the same
 * way and, at γ ≳ 300, squeezed into one point ahead — the time-jump picture.
 * The galactic band is diluted ~4300 K starlight. Nothing is coloured by hand.
 *
 * A photo sky cannot feed this style: a JPEG has no temperatures to shift.
 */
import {
  F_MAG0,
  LUMA,
  OMEGA_SUN,
  SUN_MAG,
  boostedSkyFlux,
  luminance,
  radianceRGB,
  seededRandom,
} from "../physics.js";

const STAR_N = 36000;
const M_MIN = -1.4;
const M_MAX = 8.8;
/** Like an eye or a camera: exposure closes down once one source dominates. */
const ADAPT_K = 1e5;
const BASE_EXPOSURE = 10 / F_MAG0;

/** The galactic plane, tilted to the line of flight so the band crosses the view. */
const TILT = 1.05;
const SPIN = 0.6;
function galToWorld([x, y, z]) {
  const y1 = y * Math.cos(TILT) - z * Math.sin(TILT);
  const z1 = y * Math.sin(TILT) + z * Math.cos(TILT);
  return [x * Math.cos(SPIN) - y1 * Math.sin(SPIN), x * Math.sin(SPIN) + y1 * Math.cos(SPIN), z1];
}
/** world -> galactic, column-major mat3 for GLSL. */
const GAL = (() => {
  const ex = galToWorld([1, 0, 0]);
  const ey = galToWorld([0, 1, 0]);
  const ez = galToWorld([0, 0, 1]);
  return new Float32Array([ex[0], ey[0], ez[0], ex[1], ey[1], ez[1], ex[2], ey[2], ez[2]]);
})();

/** A procedural catalogue with a realistic spread of brightness and temperature. */
function makeStars() {
  const rand = seededRandom(20261129);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const slope = 0.45 * Math.LN10; // N(<m) grows ~0.45 dex per magnitude
  const e0 = Math.exp(slope * M_MIN);
  const e1 = Math.exp(slope * M_MAX);
  const data = new Float32Array(STAR_N * 5);
  for (let i = 0; i < STAR_N; i += 1) {
    let d;
    if (rand() < 0.55) {
      const lon = 2 * Math.PI * rand();
      const lat = gauss() * 0.13;
      d = galToWorld([Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)]);
    } else {
      const z = 2 * rand() - 1;
      const a = 2 * Math.PI * rand();
      const r = Math.sqrt(1 - z * z);
      d = [r * Math.cos(a), r * Math.sin(a), z];
    }
    const m = Math.log(e0 + rand() * (e1 - e0)) / slope;
    const r = rand();
    const T = r < 0.03 ? 12000 + 18000 * rand()
      : r < 0.14 ? 7500 + 3500 * rand()
        : r < 0.34 ? 5800 + 1700 * rand()
          : r < 0.78 ? 4000 + 1600 * rand()
            : 3000 + 1000 * rand();
    // Ω chosen so the star's visible flux at rest matches its magnitude.
    const omega = (OMEGA_SUN * Math.pow(10, -0.4 * (m - SUN_MAG))) / Math.max(luminance(radianceRGB(T)), 1e-12);
    data.set([d[0], d[1], d[2], T, omega], i * 5);
  }
  return data;
}

export const starbow = {
  id: "starbow",
  number: "01",
  title: "Starbow",
  titleZh: "星虹",
  defaults: { phi: Math.atanh(0.9), tbg: 2.725 },

  sky: /* glsl */ `
uniform vec3 s_glow;
uniform float s_glowW;
uniform float s_mw;
uniform mat3 s_gal;
float sb_hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sb_noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sb_hash(i), sb_hash(i + vec3(1,0,0)), f.x), mix(sb_hash(i + vec3(0,1,0)), sb_hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sb_hash(i + vec3(0,0,1)), sb_hash(i + vec3(1,0,1)), f.x), mix(sb_hash(i + vec3(0,1,1)), sb_hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
vec3 travelSky(vec3 ro, vec3 rd) {
  float thp = atan(length(rd.xy), -rd.z);
  float D = dopplerShip(thp, uPhi);
  vec3 rest = restDirection(rd, uPhi);
  vec3 col = bb(D * uTbg);                                  // the background of this epoch, boosted
  vec3 g = s_gal * rest;
  float lat = asin(clamp(g.z, -1.0, 1.0));
  float band = exp(-lat * lat / (2.0 * 0.10 * 0.10)) * (0.5 + 0.5 * sb_noise(rest * 9.0)) * (0.6 + 0.4 * sb_noise(rest * 37.0));
  float dust = smoothstep(0.45, 0.75, sb_noise(rest * 14.0 + 3.1)) * exp(-lat * lat / (2.0 * 0.03 * 0.03));
  col += s_mw * band * (1.0 - 0.75 * dust) * 7.0e-12 * bb(D * 4300.0);   // unresolved starlight
  vec3 energy = col * uPixOmega;
  // the squeezed background as one point source: the camera's glare around it
  float t2 = thp * thp;
  energy += s_glow * uPixOmega * (exp(-t2 / (2.0 * s_glowW * s_glowW)) / (6.2832 * s_glowW * s_glowW)
    + 0.08 / (3.1416 * 0.002) / ((1.0 + t2 / 0.002) * (1.0 + t2 / 0.002))
    + 0.01 / (3.1416 * 0.03) / ((1.0 + t2 / 0.03) * (1.0 + t2 / 0.03)));
  return energy;
}`,

  points: {
    count: STAR_N,
    stride: 5,
    attributes: [["aDir", 3, 0], ["aT", 1, 3], ["aOmega", 1, 4]],
    data: null, // filled lazily by `pointData()`
    glsl: /* glsl */ `
bool travelPoint(out vec3 dirShip, out vec3 energy) {
  float s = length(aDir.xy);
  float th = atan(s, -aDir.z);
  float thp = 2.0 * atan(exp(-uPhi) * tan(0.5 * th));
  float D = dopplerRest(th, uPhi);
  vec2 perp = s > 1e-7 ? aDir.xy / s : vec2(1.0, 0.0);
  dirShip = vec3(perp * sin(thp), -cos(thp));
  energy = aOmega / (D * D) * bb(D * aT);    // a blackbody of D·T, its solid angle shrunk by D²
  return true;
}`,
  },

  pointData() {
    if (!this.points.data) this.points.data = makeStars();
    return this.points.data;
  },

  /** Per-frame uniforms and exposure from the ride state. */
  frame(state) {
    const glow = boostedSkyFlux(state.phi, state.tbg);
    const glowY = luminance(glow.rgb);
    const adapt = 1 / (1 + (glowY * BASE_EXPOSURE) / ADAPT_K);
    return {
      exposure: BASE_EXPOSURE * adapt,
      uniforms: {
        s_glow: ["3f", glow.rgb],
        s_glowW: ["1f", Math.max(glow.spread, state.pixelAngle * 1.2)],
        s_mw: ["1f", state.galaxy === false ? 0 : 1],
        s_gal: ["m3", GAL],
      },
      readout: {
        pointMagnitude: glowY > F_MAG0 * 1e-3 ? -2.5 * Math.log10(glowY / F_MAG0) : null,
        adapt,
      },
    };
  },
};

export { LUMA };
