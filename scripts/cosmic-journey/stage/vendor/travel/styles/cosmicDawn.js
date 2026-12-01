/**
 * 04 Cosmic dawn — the first stars (100–500 million years).
 *
 * After the dark ages, the first (Population III) stars form: tens to
 * hundreds of solar masses, surfaces near 100,000 K, so blue-white. Their
 * ultraviolet light ionises the neutral hydrogen around them into a growing
 * bubble (a Strömgren sphere). Recombining hydrogen glows in its own lines —
 * Hα red and Hβ blue-green at about 2.9 : 1 — which mix to the pink of an
 * HII region. These stars have NO metals yet, so no oxygen-green: the colour
 * is hydrogen's alone. They live only 2–3 million years and end in
 * supernovae; their bubbles linger, overlap and merge — reionization.
 *
 * Exaggerations, stated: the bubbles' light is brightened (real HII regions at
 * this distance would be faint to an eye), and a star's whole life is sped up
 * to seconds.
 *
 * Geometry is exact per ray: the lattice cells the ray crosses are walked and
 * each bubble's chord length is computed in closed form (an optically thin
 * glowing ball is as bright as the path through it).
 */
const CELL = 210;
const JIT = 0.15;
const R_MAX = CELL * (1 - 2 * JIT) * 0.97;
const LIFE = 9; // seconds for one star's life in the ride

export const cosmicDawn = {
  id: "cosmic-dawn",
  number: "04",
  title: "Cosmic dawn",
  titleZh: "宇宙黎明",
  defaults: { phi: Math.atanh(0.3), tbg: 2.725 * 16 },
  skyScale: 0.75,
  sky: /* glsl */ `
uniform float s_travel;
const float CD_CELL = ${CELL.toFixed(3)};
const float CD_JIT = ${JIT.toFixed(3)};
const float CD_RMAX = ${R_MAX.toFixed(3)};
const float CD_LIFE = ${LIFE.toFixed(3)};
vec3 cd_hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float cd_hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cd_noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cd_hash(i), cd_hash(i + vec3(1,0,0)), f.x), mix(cd_hash(i + vec3(0,1,0)), cd_hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(cd_hash(i + vec3(0,0,1)), cd_hash(i + vec3(1,0,1)), f.x), mix(cd_hash(i + vec3(0,1,1)), cd_hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float cd_ball(vec3 oc, vec3 dir, float R, float t0, float t1) {
  float tc = dot(oc, dir);
  float b2 = dot(oc, oc) - tc * tc;
  float h2 = R * R - b2;
  if (h2 <= 0.0) return 0.0;
  float h = sqrt(h2);
  return max(0.0, min(t1, tc + h) - max(t0, tc - h));
}
// hydrogen's own light: Hα (656 nm) and Hβ (486 nm) at the recombination ratio
const vec3 H_ALPHA = vec3(1.0, 0.05, 0.12);
const vec3 H_BETA = vec3(0.0, 0.62, 1.0);
vec3 travelSky(vec3 ro, vec3 rd) {
  float thp = atan(length(rd.xy), -rd.z);
  float D = dopplerShip(thp, uPhi);
  vec3 o = ro + vec3(0.0, 0.0, -s_travel);
  vec3 dir = restDirection(rd, uPhi);   // aberration, as for the stars
  float maxDist = 1300.0;
  float pix = sqrt(uPixOmega);
  vec3 line = 2.86 * H_ALPHA + H_BETA;
  vec3 glow = vec3(0.0);
  vec3 stars = vec3(0.0);
  vec3 cell = floor(o / CD_CELL);
  vec3 stp = sign(dir);
  vec3 inv = 1.0 / max(abs(dir), vec3(1e-6));
  vec3 tNext = ((cell + max(stp, 0.0)) * CD_CELL - o) * stp * inv;
  vec3 tDelta = CD_CELL * inv;
  float t0 = 0.0;
  for (int it = 0; it < 16; it++) {
    float t1 = min(min(min(tNext.x, tNext.y), tNext.z), maxDist);
    float fadeDist = 1.0 - smoothstep(0.55 * maxDist, maxDist, 0.5 * (t0 + t1));
    for (int i = 0; i < 8; i++) {
      vec3 k = cell + vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1));
      vec3 h = cd_hash3(k);
      if (h.y > 0.17) continue;
      vec3 c = (k + (h - 0.5) * 2.0 * CD_JIT) * CD_CELL;
      vec3 oc = c - o;
      float age = fract(uTime / CD_LIFE + h.x * 5.31);          // 0 born … 1 gone
      float alive = step(age, 0.62);                           // the star burns for 62% of the cycle
      float R = CD_RMAX * (0.25 + 0.75 * smoothstep(0.0, 0.6, age)) * (0.55 + 0.45 * h.z);
      // fades all the way out before the cycle restarts (no pop)
      float bright = smoothstep(0.0, 0.08, age) * (1.0 - 0.85 * smoothstep(0.62, 0.8, age)) * (1.0 - smoothstep(0.85, 1.0, age));
      // the glowing ball, plus a brighter ionisation front at its edge
      float chord = cd_ball(oc, dir, R, t0, t1);
      if (chord > 0.0) {
        float front = chord - cd_ball(oc, dir, R * 0.9, t0, t1);
        // an HII region is clumpy, not a smooth ball: mottle it where the ray passes
        vec3 q = (o + dir * clamp(dot(oc, dir), t0, t1)) * 0.022 + h * 40.0;
        float clump = 0.25 + 1.5 * cd_noise(q) * (0.4 + 0.9 * cd_noise(q * 2.7));
        glow += fadeDist * bright * clump * (0.00048 * chord + 0.00045 * front) * line;
      }
      // the star itself, counted once: only in the cell piece containing its closest approach
      float tc = dot(oc, dir);
      if (tc > t0 && tc <= t1) {
        float ang = sqrt(max(dot(oc, oc) - tc * tc, 0.0)) / tc;
        float sigma = max(pix * 0.8, 0.0006);
        float flux = 2.5e5 / (tc * tc);
        // a supernova flash as the star dies
        float sn = exp(-pow((age - 0.625) / 0.012, 2.0)) * 40.0;
        float psf = exp(-ang * ang / (2.0 * sigma * sigma)) + 0.04 * exp(-ang * ang / (2.0 * 36.0 * sigma * sigma));
        stars += fadeDist * (alive + sn) * flux * psf * bb(D * 1.0e5) / max(dot(bb(1.0e5), vec3(0.2126, 0.7152, 0.0722)), 1e-6);
      }
    }
    if (t1 >= maxDist) break;
    t0 = t1;
    if (tNext.x <= tNext.y && tNext.x <= tNext.z) { cell.x += stp.x; tNext.x += tDelta.x; }
    else if (tNext.y <= tNext.z) { cell.y += stp.y; tNext.y += tDelta.y; }
    else { cell.z += stp.z; tNext.z += tDelta.z; }
  }
  // the dark ages' neutral hydrogen: nearly black, the faintest cold tint
  vec3 haze = vec3(0.004, 0.012, 0.014);
  return haze + glow * D * D + stars;
}`,
  frame(state) {
    return {
      exposure: 1.0,
      uniforms: { s_travel: ["1f", (state.time * 60 * (0.3 + Math.tanh(state.phi))) % 1e6] },
      readout: {},
    };
  },
};
