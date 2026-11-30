/**
 * The film's own skies, on the Space Travel style contract (vendor/travel/styles/index.js). Each is built FROM a
 * vendored style without editing it (the vendored files stay byte-identical to SOURCE.md), and has its own id, since
 * the host caches programs by id.
 *
 *   starless      the dark ages: starbow's optics with no stars and no galaxy, only the boosted background
 *   home          the wormhole, its far side our own galaxy seen from outside (script 8:00–8:50: "Ahead of us is
 *                 our own galaxy, the Milky Way. Home.") instead of the lab's warm nebula sky
 *   islandOutside E5 seen from OUTSIDE the merged galaxy, so the one galaxy hangs in an empty sky (script 9:40)
 *   seeds         quantum seeds and inflation (script 3:50): jittering ripples, stretched until they freeze
 *   fabric        Q3 as vendored
 *   full(style)   a half-resolution style drawn at full resolution (the film is not on a real-time budget)
 */
import { TRAVEL_STYLES } from "./vendor/travel/styles/index.js";
import { entanglementFabric, islandUniverse } from "./vendor/travel/styles/skies.js";
import { SKY_FIELD_GLSL } from "./vendor/travel/styles/skyField.js";

const style = id => TRAVEL_STYLES.find(s => s.id === id);
export const starbow = style("starbow");
export const photonFog = style("photon-fog");
export const lastLight = style("last-light");
export const cosmicDawn = style("cosmic-dawn");
export const cosmicWeb = style("cosmic-web");
export const wormhole = style("wormhole");
export const warp = style("warp");
export const fabric = entanglementFabric;

const fullCache = new Map();
export function full(s) {
  if (!s.skyScale || s.skyScale >= 1) return s;
  if (!fullCache.has(s.id)) fullCache.set(s.id, { ...s, id: `${s.id}@full`, skyScale: 1 });
  return fullCache.get(s.id);
}

/** The dark ages: no stars have formed yet, so the sky is only the (boosted) background glow of the epoch. */
export const starless = {
  ...starbow,
  id: "film-starless",
  points: undefined,
  pointData: undefined,
  frame: state => starbow.frame({ ...state, galaxy: false }),
};

/**
 * Our galaxy from outside, about 30° across, ahead (−Z) and a little up: a barred spiral seen at ~55°, its old
 * yellow bulge and bar, two main arms of young blue-white stars with pink HII knots, dust lanes on the arms' inner
 * edges, a sparse field of foreground stars. Colours are blackbodies (bulge 4500 K, arms 9000 K) and hydrogen pink.
 */
const MILKY_WAY_GLSL = /* glsl */ `
vec3 film_lum(float T) { vec3 c = bb(T); return c / max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-6); }
vec3 film_milkyWay(vec3 n, float pix) {
  vec3 c = normalize(vec3(0.06, 0.10, -1.0));             // the galaxy's centre
  vec3 N = normalize(vec3(0.15, 0.82, 0.55));            // its disc's normal: tilted ~55° to the line of sight
  float Dg = 1.0, Rg = 0.42;                              // distance and radius: ~45° across
  vec3 col = sf_starLayer(n, 90.0, 0.30, 1.0, pix, 61.0) * 0.7 + sf_starLayer(n, 220.0, 0.35, 1.0, pix, 83.0) * 0.35;
  // the Large and Small Magellanic Clouds, below the disc; faint distant galaxies everywhere else
  vec3 lmc = normalize(c + vec3(0.30, -0.36, 0.05)), smc = normalize(c + vec3(0.42, -0.30, 0.02));
  float dl = acos(clamp(dot(n, lmc), -1.0, 1.0)), ds = acos(clamp(dot(n, smc), -1.0, 1.0));
  float clouds = exp(-pow(dl / 0.045, 2.0)) * (0.5 + sf_fbm(n * 60.0)) + 0.5 * exp(-pow(ds / 0.025, 2.0)) * (0.5 + sf_fbm(n * 80.0 + 3.0));
  col += clouds * 0.16 * film_lum(7000.0);
  vec3 gc = floor(n * 40.0);
  vec3 gh = sf_hash3(gc + 211.0);
  if (gh.x < 0.08) {
    vec3 gp = normalize(gc + 0.2 + 0.6 * sf_hash3(gc + 5.0));
    float ga = acos(clamp(dot(n, gp), -1.0, 1.0));
    col += 0.05 * exp(-pow(ga / (0.002 + 0.004 * gh.y), 2.0)) * film_lum(5000.0 + 3000.0 * gh.z);
  }
  float dn = dot(n, N);
  if (abs(dn) < 1e-4) return col;
  float t = Dg * dot(c, N) / dn;
  if (t <= 0.0) return col;
  vec3 p = n * t - c * Dg;
  vec3 e1 = normalize(cross(N, vec3(0.0, 0.0, 1.0)));
  vec3 e2 = cross(N, e1);
  vec2 q = vec2(dot(p, e1), dot(p, e2)) / Rg;
  // the bar, rotated in the disc
  float ca = cos(0.5), sa = sin(0.5);
  vec2 b = vec2(ca * q.x - sa * q.y, sa * q.x + ca * q.y);
  float r = length(q);
  float th = atan(q.y, q.x);
  // two logarithmic arms, pitch ~13°, starting at the bar's ends
  float phase = th - log(max(r, 0.02) / 0.22) / tan(0.23);
  float arm = pow(0.5 + 0.5 * cos(2.0 * phase), 5.0);
  float armIn = pow(0.5 + 0.5 * cos(2.0 * phase + 0.55), 7.0);    // the inner edge, where the dust lies
  vec3 tex = vec3(q * 9.0, 1.3);
  float clump = sf_fbm(tex) * (0.6 + 0.8 * sf_noise(vec3(q * 31.0, 4.0)));
  float disc = exp(-r / 0.30) * smoothstep(1.15, 0.85, r);
  float bulge = exp(-pow(r / 0.085, 0.9));
  float bar = exp(-pow(b.x / 0.24, 2.0) - pow(b.y / 0.065, 2.0));
  float armLight = arm * disc * smoothstep(0.12, 0.3, r) * (0.45 + 0.9 * clump);
  float dust = armIn * disc * smoothstep(0.08, 0.25, r) * smoothstep(0.3, 0.75, sf_fbm(tex * 1.7 + 5.0));
  float hii = pow(max(sf_noise(vec3(q * 46.0, 9.0)) - 0.55, 0.0) * 2.2, 3.0) * arm * disc * 6.0;
  vec3 light = film_lum(4500.0) * (1.6 * bulge + 0.55 * bar + 0.12 * disc)
             + film_lum(9000.0) * 0.55 * armLight
             + vec3(1.0, 0.38, 0.58) * hii;
  // half-resolved stars in the disc: a grainy sparkle
  light += sf_starLayer(n, 900.0, 0.5 * disc, 1.0, pix, 77.0) * 0.25 * (0.4 + armLight);
  return col + light * (1.0 - 0.75 * dust);
}
`;

const wormholeSky = wormhole.sky
  .replace("vec3 travelSky(vec3 ro, vec3 rd) {", `${MILKY_WAY_GLSL}\nvec3 travelSky(vec3 ro, vec3 rd) {`)
  .replace("sf_otherSky(n, 1.0, pix)", "film_milkyWay(n, pix)");
if (!wormholeSky.includes("film_milkyWay(n, pix)")) throw new Error("wormhole sky changed: re-check filmStyles.home");
export const home = { ...wormhole, id: "film-wormhole-home", sky: wormholeSky };

/**
 * E5 from outside. The vendored E5 puts the museum INSIDE the merged galaxy; the film's ship has flown out of it, so
 * the galaxy is one big yellow glow in an otherwise empty sky. Same Hernquist light profile, flattening, axis,
 * 4200 K colour and old-star layers as E5; the line-of-sight integral is centred on the ray's closest approach.
 */
const iuPrefix = islandUniverse.sky.split("vec3 travelSky(")[0];
export const islandOutside = {
  ...islandUniverse,
  id: "film-island-outside",
  sky: /* glsl */ `
uniform float s_obs;
uniform float s_gain;
uniform vec3 s_dir;
${iuPrefix}
vec3 travelSky(vec3 ro, vec3 rd) {
  float pix = sqrt(uPixOmega);
  vec3 toCentre = normalize(s_dir);
  vec3 obs = -toCentre * s_obs;
  vec3 axis = normalize(vec3(0.2, 1.0, 0.1));
  float a = 0.04;
  float tc = max(dot(-obs, rd), 0.0);
  float column = 0.0;
  const int N = 96;
  for (int i = 0; i < N; i++) {
    float u = (float(i) + 0.5) / float(N) * 2.0 - 1.0;   // −1 … 1 around the closest approach
    float s = tc + sign(u) * 1.5 * u * u;
    float ds = 1.5 * 2.0 * abs(u) * 2.0 / float(N);
    if (s < 0.0) continue;
    vec3 p = obs + rd * s;
    float along = dot(p, axis);
    vec3 q = p + axis * along * 0.35;
    float r = length(q) + 1e-3;
    column += ds / (r * pow(r + a, 3.0));
  }
  vec3 glow = s_gain * 1.6e-5 * column * bb(4200.0) / max(dot(bb(4200.0), vec3(0.2126, 0.7152, 0.0722)), 1e-6);
  // resolved old stars only where the galaxy is; past its edge there is nothing
  float g = clamp(log(1.0 + column * 2e-3) / 3.0, 0.0, 1.0);
  vec3 stars = iu_starLayer(rd, 70.0, 0.55 * g, pix, 3.0) + iu_starLayer(rd, 190.0, 0.5 * g, pix, 9.0) * 0.45;
  return glow + stars * g;
}`,
  frame(state) {
    return {
      exposure: 1.0,
      uniforms: { s_obs: ["1f", state.obs ?? 0.7], s_gain: ["1f", state.gain ?? 1], s_dir: ["3f", state.dir ?? [-0.84, -0.1, -0.53]] },
      readout: {},
    };
  },
};

/**
 * Quantum seeds (script 3:50–4:10). Not a place the ship could be: an abstract picture, first person looking −Z.
 * The field is a sum of noise octaves of equal amplitude (a scale-invariant spectrum). Octave j has a fixed PHYSICAL
 * size; on screen its frequency is k = K0·2^(j − s), s = log2 of how far space has stretched. Inflation stretches
 * space exponentially, so s grows LINEARLY in time. While an octave is smaller than the horizon (k > KH) it jitters
 * (a quantum fluctuation, oscillating at a rate ∝ k); once stretched past the horizon it FREEZES: it keeps its last
 * shape and only grows. Its phase is ∫ rate dt = 1.2·K0·2^j·η(t), η the conformal time, done here in double
 * precision. New tiny ripples keep entering at the small end. What is left is a frozen mottled pattern.
 * state: { time, t0 (stretching starts), rate (ds/dt), sMax (when it ends) }.
 */
const SEEDS_K0 = 0.5;
const SEEDS_KH = 3.0;
const SEEDS_SLOTS = 9;
/** Jitter faster than ~0.35 rad per frame reads as strobing, not shimmer: cap each ripple's rate there. */
const SEEDS_OMEGA_MAX = 10.5;
function seedsClock(t, t0, rate, sMax) {
  const sAt = x => (x < t0 ? 0 : Math.min(sMax, rate * (x - t0)));
  const s = sAt(t);
  const is = Math.floor(s);
  const taus = [];
  const frozen = [];
  const dt = 1 / 240;
  for (let i = 0; i < SEEDS_SLOTS; i += 1) {
    const j = i + is;
    const sf = j + Math.log2(SEEDS_K0 / SEEDS_KH);         // s at which octave j outgrows the horizon
    const isFrozen = s > 0 && s > sf;
    const tFreeze = sf <= 0 ? t0 : t0 + sf / rate;
    const tEnd = isFrozen ? Math.min(t, tFreeze) : t;
    // phase = ∫ min(1.2·k(t'), Ω_max) dt', k(t') = K0·2^(j − s(t')): the ripple's own clock, slowed as it stretches
    let tau = 0;
    for (let x = 0; x < tEnd; x += dt) {
      const k = SEEDS_K0 * Math.pow(2, j - sAt(x + dt / 2));
      tau += Math.min(1.2 * k, SEEDS_OMEGA_MAX) * Math.min(dt, tEnd - x);
    }
    taus.push(tau % (2 * Math.PI));
    frozen.push(isFrozen ? 1 : 0);
  }
  return { s, taus, frozen };
}
export const seeds = {
  id: "film-seeds",
  number: "Q0",
  title: "Quantum seeds",
  titleZh: "量子种子",
  defaults: { phi: 0, tbg: 0 },
  sky: /* glsl */ `
uniform float s_stretch;
uniform vec4 s_tauA, s_tauB, s_tauC;
uniform vec4 s_frzA, s_frzB, s_frzC;
${SKY_FIELD_GLSL}
float qs_noise(vec2 p, float j, float salt) {
  vec3 o = vec3(sf_hash(vec3(j, 1.0, salt)), sf_hash(vec3(j, 5.0, salt + 3.0)), sf_hash(vec3(j, 9.0, salt + 6.0))) * 60.0;
  return sf_noise(vec3(p, 0.5) + o) * 2.0 - 1.0;
}
vec3 travelSky(vec3 ro, vec3 rd) {
  vec2 p = rd.xy / max(-rd.z, 0.05);
  float s = s_stretch, fs = fract(s), is = floor(s);
  float taus[12] = float[12](s_tauA.x, s_tauA.y, s_tauA.z, s_tauA.w, s_tauB.x, s_tauB.y, s_tauB.z, s_tauB.w, s_tauC.x, s_tauC.y, s_tauC.z, s_tauC.w);
  float frz[12] = float[12](s_frzA.x, s_frzA.y, s_frzA.z, s_frzA.w, s_frzB.x, s_frzB.y, s_frzB.z, s_frzB.w, s_frzC.x, s_frzC.y, s_frzC.z, s_frzC.w);
  // two fields: the ripples still jittering (a faint blue shimmer) and the ones frozen past the horizon (the seeds)
  float jit = 0.0, frozen = 0.0, wj = 0.0, wf = 0.0;
  for (int i = 0; i < ${SEEDS_SLOTS}; i++) {
    float x = float(i) - fs;                         // log2 of the octave's screen frequency over K0
    float j = float(i) + is;
    float k = ${SEEDS_K0.toFixed(3)} * exp2(x);
    // fade out once bigger than the frame, fade in from ~8 px, so the zoom never jumps
    float w = smoothstep(0.0, 1.0, x) * smoothstep(${(SEEDS_SLOTS - 0.5).toFixed(1)}, ${(SEEDS_SLOTS - 3.0).toFixed(1)}, x);
    w *= exp2(-0.25 * x);                            // a slightly red spectrum, so the eye reads the shapes, not grain
    vec2 q = p * k;
    float v = qs_noise(q, j, 7.0) * cos(taus[i]) + qs_noise(q, j, 21.0) * sin(taus[i]);
    if (frz[i] > 0.5) { frozen += w * v; wf += w * w; }
    else { jit += w * v; wj += w * w; }
  }
  float total = sqrt(wf + wj);
  jit /= max(total, 1e-3);
  frozen /= max(total, 1e-3);
  float share = wf / max(wf + wj, 1e-3);           // 0 before inflation, → 1 as the seeds take over
  vec3 col = vec3(0.012, 0.008, 0.04);
  col += vec3(0.20, 0.26, 0.75) * smoothstep(-0.2, 1.1, jit) * 0.75;               // the shimmer
  float seed = smoothstep(-0.15, 0.9, frozen);
  col += mix(vec3(0.25, 0.2, 0.7), vec3(0.75, 0.92, 1.0), seed) * seed * (0.4 + 1.1 * share);
  col += vec3(1.0, 0.95, 0.85) * pow(smoothstep(0.55, 1.2, frozen), 2.0) * share;   // the brightest knots
  return col;
}`,
  frame(state) {
    const { s, taus, frozen } = seedsClock(state.time, state.t0 ?? 1e9, state.rate ?? 1, state.sMax ?? 10);
    // three vec4 packs = 12 slots; the unused ones are zero (an uneven pack is rejected by uniform4fv)
    const v4 = (a, o) => [0, 1, 2, 3].map(k => a[o + k] ?? 0);
    return {
      exposure: 1.0,
      uniforms: {
        s_stretch: ["1f", s],
        s_tauA: ["4f", v4(taus, 0)], s_tauB: ["4f", v4(taus, 4)], s_tauC: ["4f", v4(taus, 8)],
        s_frzA: ["4f", v4(frozen, 0)], s_frzB: ["4f", v4(frozen, 4)], s_frzC: ["4f", v4(frozen, 8)],
      },
      readout: { stretch: s, frozen: frozen.reduce((a, b) => a + b, 0) },
    };
  },
};
