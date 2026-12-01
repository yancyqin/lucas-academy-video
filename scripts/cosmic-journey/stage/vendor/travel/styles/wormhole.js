/**
 * 06 Wormhole — a traversable Ellis (Morris–Thorne type) wormhole, lensed
 * by integrating its null geodesics. No artistic warping: every pixel looks
 * up where its ray really ends.
 *
 * Metric: ds² = −dt² + dl² + (b0² + l²) dΩ², throat radius b0, l the proper
 * radial distance (l > 0 our universe, l < 0 the other). It needs exotic
 * (negative-energy) matter to stay open — that part is hypothesis; the optics
 * are exact. g_tt = −1 everywhere, so there is no gravitational redshift:
 * this wormhole only bends light.
 *
 * For a camera at l_c, a ray leaving at angle α from the direction of the
 * throat has impact parameter b = r(l_c)·sin α. Rays with b < b0 pass through
 * into the other universe; the rest turn around and stay. The table stores,
 * per (α, l_c), the total angle φ the ray sweeps round the throat and which
 * universe it ends in. Near b = b0 the sweep diverges — the bright ring of
 * stacked images at the throat's edge.
 */
import { SKY_FIELD_GLSL } from "./skyField.js";

const NA = 768;          // α samples
const NL = 40;           // camera-distance samples
const L_MIN = 0.03;
const L_MAX = 16;        // in throat radii
const L_FAR = 80;        // integrate to here, then add the asymptotic remainder

export const rowDistance = row => L_MIN * Math.pow(L_MAX / L_MIN, row / (NL - 1));
const distanceRow = l => (Math.log(Math.min(Math.max(l, L_MIN), L_MAX) / L_MIN) / Math.log(L_MAX / L_MIN)) * (NL - 1);

/**
 * One null geodesic in the equatorial plane, b0 = 1. Second-order form
 * l'' = b² l / r⁴ (from l'² + b²/r² = 1), φ' = b / r². Returns the total
 * sweep and the side it escapes to (+1 ours, −1 the other).
 */
export function traceEllis(lc, alpha) {
  const r2 = l => 1 + l * l;
  const b = Math.sqrt(r2(lc)) * Math.sin(alpha);
  let l = lc;
  let v = -Math.cos(alpha); // dl/dλ: toward the throat when α < 90°
  let phi = 0;
  const acc = x => (b * b * x) / (r2(x) * r2(x));
  for (let i = 0; i < 40000; i += 1) {
    if (Math.abs(l) > L_FAR) break;
    const r = Math.sqrt(r2(l));
    // finer near the throat and near a turning point (small |v|)
    const h = Math.min(0.05 * r, 0.02 + 0.5 * Math.abs(v) * r) * 0.5 + 1e-3;
    // RK4 on (l, v, φ)
    const k1l = v, k1v = acc(l), k1p = b / r2(l);
    const k2l = v + 0.5 * h * k1v, k2v = acc(l + 0.5 * h * k1l), k2p = b / r2(l + 0.5 * h * k1l);
    const k3l = v + 0.5 * h * k2v, k3v = acc(l + 0.5 * h * k2l), k3p = b / r2(l + 0.5 * h * k2l);
    const k4l = v + h * k3v, k4v = acc(l + h * k3l), k4p = b / r2(l + h * k3l);
    l += (h / 6) * (k1l + 2 * k2l + 2 * k3l + k4l);
    v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
    phi += (h / 6) * (k1p + 2 * k2p + 2 * k3p + k4p);
  }
  // the rest of the way to infinity is flat space: an outgoing straight line
  // still has asin(b / r) to sweep
  phi += Math.asin(Math.min(1, b / Math.sqrt(r2(l))));
  return { phi, side: l > 0 ? 1 : -1, b };
}

let cachedTable = null;
/** The (α, l_c) table: R = sweep φ, G = side. Built once, lazily (~0.3 s). */
export function wormholeTable() {
  if (cachedTable) return cachedTable;
  const data = new Float32Array(NA * NL * 4);
  for (let row = 0; row < NL; row += 1) {
    const lc = rowDistance(row);
    for (let i = 0; i < NA; i += 1) {
      const alpha = (Math.PI * (i + 0.5)) / NA;
      const { phi, side } = traceEllis(lc, alpha);
      const k = (row * NA + i) * 4;
      data[k] = phi;
      data[k + 1] = side;
      data[k + 2] = 0;
      data[k + 3] = 1;
    }
  }
  cachedTable = { key: "ellis-v1", width: NA, height: NL, data };
  return cachedTable;
}

/** Throat crossing as a ride: progress 0 → 1 runs l_c from +12 through 0 to −12. */
export function wormholeDistance(progress) {
  const p = Math.min(1, Math.max(0, progress));
  const e = p < 0.5 ? 0.5 * Math.pow(2 * p, 0.8) : 1 - 0.5 * Math.pow(2 * (1 - p), 0.8);
  return 12 * (1 - 2 * e);
}

export const wormhole = {
  id: "wormhole",
  number: "06",
  title: "Wormhole",
  titleZh: "虫洞",
  defaults: { phi: 0, tbg: 2.725 },
  rideSeconds: 16,
  sky: /* glsl */ `
uniform sampler2D s_table;
uniform float s_row;     // fractional table row for |l_c|
uniform float s_flip;    // 0 before the crossing, 1 after
${SKY_FIELD_GLSL}
const float WH_NA = ${NA}.0;
vec2 wh_lookup(float alpha, float row) {
  float u = alpha / 3.14159265 * WH_NA - 0.5;
  int i0 = int(clamp(floor(u), 0.0, WH_NA - 1.0));
  int i1 = min(i0 + 1, int(WH_NA) - 1);
  float fu = clamp(u - float(i0), 0.0, 1.0);
  int r0 = int(floor(row));
  int r1 = min(r0 + 1, ${NL - 1});
  float fr = row - float(r0);
  vec2 a = mix(texelFetch(s_table, ivec2(i0, r0), 0).rg, texelFetch(s_table, ivec2(i1, r0), 0).rg, fu);
  vec2 b = mix(texelFetch(s_table, ivec2(i0, r1), 0).rg, texelFetch(s_table, ivec2(i1, r1), 0).rg, fu);
  // the side must not be blended across the throat's edge
  float side = texelFetch(s_table, ivec2(fu < 0.5 ? i0 : i1, fr < 0.5 ? r0 : r1), 0).g;
  return vec2(mix(a.x, b.x, fr), side);
}
vec3 travelSky(vec3 ro, vec3 rd) {
  // before the crossing the throat is ahead (−Z); after it, behind (+Z)
  vec3 toThroat = s_flip < 0.5 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 0.0, 1.0);
  float alpha = acos(clamp(dot(rd, toThroat), -1.0, 1.0));
  vec3 lateral = rd - dot(rd, toThroat) * toThroat;
  float ll = length(lateral);
  lateral = ll > 1e-6 ? lateral / ll : vec3(1.0, 0.0, 0.0);
  vec2 hit = wh_lookup(alpha, s_row);
  float phi = hit.x;
  float pix = sqrt(uPixOmega);
  bool stays = hit.y > 0.0;                       // the ray ends in the camera's own universe
  vec3 n = stays ? cos(phi) * (-toThroat) + sin(phi) * lateral
                 : cos(phi) * toThroat + sin(phi) * lateral;
  bool inOther = (s_flip > 0.5) == stays;          // which sky that is
  return inOther ? sf_otherSky(n, 1.0, pix) : sf_ourSky(n, 1.0, pix);
}`,
  frame(state) {
    const lc = wormholeDistance(state.progress ?? 0);
    return {
      exposure: 1.2,
      tables: { s_table: wormholeTable() },
      uniforms: {
        s_row: ["1f", distanceRow(Math.abs(lc))],
        s_flip: ["1f", lc < 0 ? 1 : 0],
      },
      readout: { throatDistance: lc },
    };
  },
};
