/**
 * The physics every Space Travel style shares (owner request 2026-11-28:
 * "既科学又漂亮"). Pure JS, no renderer: the lab, the museum chamber and the
 * film harness all build their uniforms from here, so a number on screen can
 * be traced to one formula.
 *
 * Conventions (they were swapped once and the whole sky went white — keep
 * them straight):
 *   - phi is the ship's rapidity: v = c·tanh(phi), γ = cosh(phi).
 *   - θ is a direction in the REST frame of the cosmos, measured from the
 *     line of flight; θ′ is the same light as seen from the ship.
 *   - aberration:  tan(θ′/2) = e^(−phi) · tan(θ/2)
 *   - Doppler:     D = γ(1 + β cos θ) = 1 / (γ(1 − β cos θ′))
 *   - a blackbody of temperature T is seen as a blackbody of D·T; a point
 *     source's flux scales as D², a surface's brightness as D⁴.
 */

/** hc/k in metre-kelvin. */
const C2 = 1.4388e-2;

/** CIE 1931 2° observer, the multi-lobe fit of Wyman, Sloan & Shirley (2013). */
const lobe = (l, mu, s1, s2) => {
  const t = (l - mu) / (l < mu ? s1 : s2);
  return Math.exp(-0.5 * t * t);
};
const cieX = l => 1.056 * lobe(l, 599.8, 37.9, 31.0) + 0.362 * lobe(l, 442.0, 16.0, 26.7) - 0.065 * lobe(l, 501.1, 20.4, 26.2);
const cieY = l => 0.821 * lobe(l, 568.8, 46.9, 40.5) + 0.286 * lobe(l, 530.9, 16.3, 31.1);
const cieZ = l => 1.217 * lobe(l, 437.0, 11.8, 36.0) + 0.681 * lobe(l, 459.0, 26.0, 13.8);

/** XYZ of a blackbody's visible radiance (arbitrary but consistent units). */
export function blackbodyXYZ(T) {
  let X = 0;
  let Y = 0;
  let Z = 0;
  for (let l = 380; l <= 780; l += 5) {
    const m = l * 1e-9;
    const x = C2 / (m * T);
    const B = x > 700 ? 0 : 1 / (Math.pow(m, 5) * Math.expm1(x));
    X += B * cieX(l);
    Y += B * cieY(l);
    Z += B * cieZ(l);
  }
  return [X, Y, Z];
}

/** Linear sRGB (D65), negatives clamped: deep-red blackbodies sit just outside the gamut. */
export function xyzToRgb([X, Y, Z]) {
  return [
    Math.max(0, 3.2406 * X - 1.5372 * Y - 0.4986 * Z),
    Math.max(0, -0.9689 * X + 1.8758 * Y + 0.0415 * Z),
    Math.max(0, 0.0557 * X - 0.2040 * Y + 1.0570 * Z),
  ];
}

export const SUN_T = 5772;
export const LUMA = [0.2126, 0.7152, 0.0722];

/**
 * The radiance table, in log2, normalised so the Sun's surface has Y = 1.
 * log2 because the range is absurd: 400 K is ~1e-12 of the Sun, the CMB
 * boosted to 1e13 K is ~1e9 of it.
 */
export const BB_TABLE = (() => {
  const N = 1024;
  const logT0 = Math.log2(400);
  const logT1 = Math.log2(2e8);
  const norm = 1 / blackbodyXYZ(SUN_T)[1];
  const data = new Float32Array(N * 4);
  for (let i = 0; i < N; i += 1) {
    const T = Math.pow(2, logT0 + ((logT1 - logT0) * i) / (N - 1));
    const rgb = xyzToRgb(blackbodyXYZ(T)).map(v => v * norm);
    for (let k = 0; k < 3; k += 1) data[i * 4 + k] = Math.log2(Math.max(rgb[k], 1e-30));
    data[i * 4 + 3] = 1;
  }
  return Object.freeze({ N, logT0, logT1, data });
})();

/** JS twin of the shader's `bb()`: linear RGB radiance of a blackbody at T. */
export function radianceRGB(T) {
  const { N, logT0, logT1, data } = BB_TABLE;
  if (!(T >= 400)) return [0, 0, 0];
  const lt = Math.log2(T);
  if (lt >= logT1) {
    // Rayleigh–Jeans: past the table the visible band grows linearly with T.
    const s = T / Math.pow(2, logT1);
    const j = (N - 1) * 4;
    return [0, 1, 2].map(k => Math.pow(2, data[j + k]) * s);
  }
  const u = ((lt - logT0) / (logT1 - logT0)) * (N - 1);
  const i = Math.floor(u);
  const f = u - i;
  return [0, 1, 2].map(k => Math.pow(2, data[i * 4 + k] * (1 - f) + data[(i + 1) * 4 + k] * f));
}

export const luminance = rgb => rgb[0] * LUMA[0] + rgb[1] * LUMA[1] + rgb[2] * LUMA[2];

/** GLSL for `vec3 bb(float T)`; the host binds the table to `uBB`. */
export function blackbodyGlsl() {
  const { N, logT0, logT1 } = BB_TABLE;
  return /* glsl */ `
uniform sampler2D uBB;
const float BB_LT0 = ${logT0.toFixed(6)}, BB_LT1 = ${logT1.toFixed(6)}, BB_N = ${N}.0;
vec3 bb(float T) {
  if (T < 400.0) return vec3(0.0);
  float lt = log2(T);
  if (lt >= BB_LT1) return exp2(texelFetch(uBB, ivec2(int(BB_N) - 1, 0), 0).rgb) * (T / exp2(BB_LT1));
  float u = (lt - BB_LT0) / (BB_LT1 - BB_LT0) * (BB_N - 1.0);
  int i = int(floor(u));
  float f = fract(u);
  return exp2(mix(texelFetch(uBB, ivec2(i, 0), 0).rgb, texelFetch(uBB, ivec2(i + 1, 0), 0).rgb, f));
}`;
}

/** Shared relativistic helpers, in the stable forms. */
export const RELATIVITY_GLSL = /* glsl */ `
// Doppler factor of light seen from ship-frame angle θ′ (1 / (γ(1 − β cos θ′))).
float dopplerShip(float thp, float phi) {
  float h = sin(0.5 * thp);
  return 1.0 / (cosh(phi) * 2.0 * h * h + exp(-phi) * cos(thp));
}
// Doppler factor of light that left from rest-frame angle θ (γ(1 + β cos θ)).
float dopplerRest(float th, float phi) {
  float h = cos(0.5 * th);
  return cosh(phi) * 2.0 * h * h - exp(-phi) * cos(th);
}
// Where a ship-frame ray came from in the rest frame; the flight axis is −Z.
vec3 restDirection(vec3 dir, float phi) {
  float s = length(dir.xy);
  float thp = atan(s, -dir.z);
  float th = 2.0 * atan(exp(phi) * tan(0.5 * thp));
  vec2 perp = s > 1e-7 ? dir.xy / s : vec2(1.0, 0.0);
  return vec3(perp * sin(th), -cos(th));
}
`;

export const dopplerRest = (th, phi) => {
  const h = Math.cos(0.5 * th);
  return Math.cosh(phi) * 2 * h * h - Math.exp(-phi) * Math.cos(th);
};
export const dopplerShip = (thp, phi) => {
  const h = Math.sin(0.5 * thp);
  return 1 / (Math.cosh(phi) * 2 * h * h + Math.exp(-phi) * Math.cos(thp));
};
export const aberrate = (th, phi) => 2 * Math.atan(Math.exp(-phi) * Math.tan(0.5 * th));

/**
 * A uniform blackbody sky of temperature Tbg (the microwave background in its
 * epoch), seen from the ship, treated as ONE source: its total visible flux
 * and the flux-weighted angular size of the spot it is squeezed into.
 * Integrated over the REST frame (dΩ′ = dΩ / D²), where D varies slowly.
 */
export function boostedSkyFlux(phi, Tbg) {
  const flux = [0, 0, 0];
  let weight = 0;
  let spread2 = 0;
  const N = 900;
  for (let i = 0; i < N; i += 1) {
    const th0 = Math.PI * Math.pow(i / N, 3);
    const th1 = Math.PI * Math.pow((i + 1) / N, 3);
    const th = 0.5 * (th0 + th1);
    const D = dopplerRest(th, phi);
    const rad = radianceRGB(D * Tbg);
    const w = (2 * Math.PI * Math.sin(th) * (th1 - th0)) / (D * D);
    for (let k = 0; k < 3; k += 1) flux[k] += rad[k] * w;
    const y = luminance(rad) * w;
    const thp = aberrate(th, phi);
    weight += y;
    spread2 += y * thp * thp;
  }
  return { rgb: flux, spread: weight > 0 ? Math.sqrt(spread2 / weight) : 0 };
}

/**
 * The mean visible luminance of a uniform blackbody sky of temperature T as
 * seen from the ship: what an eye adapts to inside a glowing fog. Averaged
 * over the SHIP frame, where the boosted forward sky is bright and small.
 */
export function meanShipLuminance(phi, T) {
  let sum = 0;
  const N = 600;
  for (let i = 0; i < N; i += 1) {
    const t0 = Math.PI * Math.pow(i / N, 2);
    const t1 = Math.PI * Math.pow((i + 1) / N, 2);
    const thp = 0.5 * (t0 + t1);
    sum += luminance(radianceRGB(dopplerShip(thp, phi) * T)) * 0.5 * Math.sin(thp) * (t1 - t0);
  }
  return sum;
}

/** The microwave background's temperature in an epoch: T = 2.725 (1 + z). */
export const cmbTemperature = z => 2.725 * (1 + z);

/** Visible flux of a magnitude-0 star in the table's units (the Sun's Ω and magnitude). */
export const OMEGA_SUN = 6.8e-5;
export const SUN_MAG = -26.74;
export const F_MAG0 = OMEGA_SUN * Math.pow(10, 0.4 * SUN_MAG);
export const magnitudeOf = flux => -2.5 * Math.log10(flux / F_MAG0);

/** Seeded generator, so a style's star field is the same on every device. */
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
