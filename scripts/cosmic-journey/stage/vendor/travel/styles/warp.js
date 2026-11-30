/**
 * 07 Warp bubble — the Alcubierre metric, with its null rays integrated.
 *
 * ds² = −dt² + (dx − v f(r) dt)² + dy² + dz², the bubble moving along +x at
 * coordinate speed v (which may exceed c — nothing moves locally faster than
 * light; space carries the bubble). In coordinates riding with the bubble
 * (ξ = x − v t) the metric is stationary:
 *     g^tt = −1,  g^tξ = v(1−f),  g^ξξ = 1 − v²(1−f)²,  g^yy = g^zz = 1,
 * with f = 1 inside (the ship floats in flat space, its clock running at
 * coordinate time — no time dilation) and f = 0 far outside (flat space in
 * which the bubble moves). The wall f(r) is Alcubierre's tanh profile.
 *
 * Rays are traced BACKWARD from the ship (at the centre) through the wall to
 * flat space; the table gives, per viewing angle, where in the sky the light
 * came from and its frequency ratio D = E_ship / E_lab = 1 / (1 + v·p_ξ).
 * Rays that stall at the wall (superluminal v has horizons) carry no light.
 *
 * Hypothesis, stated: a warp bubble needs negative energy density, which no
 * known matter provides. The picture is what such a bubble would do to light.
 */
import { SKY_FIELD_GLSL } from "./skyField.js";

const NT = 512;          // viewing-angle samples, 0 (straight ahead) … π (straight behind)
const R = 1;             // bubble radius
const SIGMA = 6;         // wall steepness

function shape(r) {
  return (Math.tanh(SIGMA * (r + R)) - Math.tanh(SIGMA * (r - R))) / (2 * Math.tanh(SIGMA * R));
}
function shapeDr(r) {
  const s1 = 1 / Math.cosh(SIGMA * (r + R));
  const s2 = 1 / Math.cosh(SIGMA * (r - R));
  return (SIGMA * (s1 * s1 - s2 * s2)) / (2 * Math.tanh(SIGMA * R));
}

/**
 * Trace one ray backward from the centre. `theta` is the viewing angle from
 * the direction of motion (+ξ). Works in the plane of (ξ, y); p_t = −1.
 * Returns the source direction's angle from +ξ in the lab frame and D, or
 * null if the ray stalls (no light reaches the ship from there).
 */
export function traceWarp(v, theta) {
  let x = 0, y = 0;
  // the photon arrives moving along −d; its covariant momentum inside (flat) is −d
  let px = -Math.cos(theta), py = -Math.sin(theta);
  const pt = -1;
  const rhs = (X, Y, PX, PY) => {
    const r = Math.hypot(X, Y);
    const f = shape(r);
    const u = v * (1 - f);
    const dX = u * pt + (1 - u * u) * PX;
    const dY = PY;
    const dHdf = -v * pt * PX + v * u * PX * PX;
    const df = shapeDr(r);
    const ex = r > 1e-9 ? X / r : 0, ey = r > 1e-9 ? Y / r : 0;
    return [dX, dY, -dHdf * df * ex, -dHdf * df * ey];
  };
  for (let i = 0; i < 6000; i += 1) {
    const r = Math.hypot(x, y);
    if (r > 4 * R) {
      const p = Math.hypot(px, py);
      // source lies opposite to the photon's lab momentum
      const nx = -px / p, ny = -py / p;
      return { theta: Math.atan2(Math.abs(ny), nx), D: 1 / (1 + v * px) };
    }
    const nearWall = Math.abs(r - R) < 0.6;
    const h = -(nearWall ? 0.004 : 0.02); // backward in the affine parameter
    const k1 = rhs(x, y, px, py);
    const k2 = rhs(x + 0.5 * h * k1[0], y + 0.5 * h * k1[1], px + 0.5 * h * k1[2], py + 0.5 * h * k1[3]);
    const k3 = rhs(x + 0.5 * h * k2[0], y + 0.5 * h * k2[1], px + 0.5 * h * k2[2], py + 0.5 * h * k2[3]);
    const k4 = rhs(x + h * k3[0], y + h * k3[1], px + h * k3[2], py + h * k3[3]);
    x += (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    y += (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    px += (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
    py += (h / 6) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3]);
    if (!Number.isFinite(x + y + px + py)) return null;
  }
  return null;
}

const tables = new Map();
/** The viewing-angle table for speed v: R = source angle, G = D (0 = no light). */
export function warpTable(v) {
  const key = `alcubierre-${v.toFixed(3)}`;
  if (tables.has(key)) return tables.get(key);
  const data = new Float32Array(NT * 4);
  for (let i = 0; i < NT; i += 1) {
    const theta = (Math.PI * (i + 0.5)) / NT;
    const hit = traceWarp(v, theta);
    data[i * 4] = hit ? hit.theta : 0;
    data[i * 4 + 1] = hit && hit.D > 0 ? hit.D : 0;
    data[i * 4 + 2] = 0;
    data[i * 4 + 3] = 1;
  }
  const table = { key, width: NT, height: 1, data };
  if (tables.size > 24) tables.clear();
  tables.set(key, table);
  return table;
}

/** The slider's rapidity is reused as the bubble's coordinate speed (0 … 3 c). */
const speedOf = phi => Math.round(Math.min(3, Math.max(0, phi)) * 50) / 50;

export const warp = {
  id: "warp",
  number: "07",
  title: "Warp bubble",
  titleZh: "曲率泡",
  defaults: { phi: 1.5, tbg: 2.725 },
  speedText: phi => `曲率泡速度 v = ${speedOf(phi).toFixed(2)} c（空间带着船走）`,
  sky: /* glsl */ `
uniform sampler2D s_table;
${SKY_FIELD_GLSL}
const float WP_N = ${NT}.0;
vec3 travelSky(vec3 ro, vec3 rd) {
  float thp = acos(clamp(-rd.z, -1.0, 1.0));       // from the direction of motion (−Z)
  float u = thp / 3.14159265 * WP_N - 0.5;
  int i0 = int(clamp(floor(u), 0.0, WP_N - 1.0));
  int i1 = min(i0 + 1, int(WP_N) - 1);
  float fu = clamp(u - float(i0), 0.0, 1.0);
  vec2 a = texelFetch(s_table, ivec2(i0, 0), 0).rg;
  vec2 b = texelFetch(s_table, ivec2(i1, 0), 0).rg;
  if (a.y <= 0.0 && b.y <= 0.0) return vec3(0.0);  // no light reaches the ship from here
  vec2 hit = a.y <= 0.0 ? b : b.y <= 0.0 ? a : mix(a, b, fu);
  vec3 lateral = vec3(rd.xy, 0.0);
  float ll = length(lateral);
  lateral = ll > 1e-6 ? lateral / ll : vec3(1.0, 0.0, 0.0);
  vec3 n = cos(hit.x) * vec3(0.0, 0.0, -1.0) + sin(hit.x) * lateral;
  // surface brightness scales as D⁴; the colour as a blackbody of D·T
  float D = hit.y;
  return sf_ourSky(n, D, sqrt(uPixOmega)) * D * D * D * D;
}`,
  frame(state) {
    const v = speedOf(state.phi);
    return {
      // the forward sky brightens as D⁴ = (1 + v)⁴; an eye would close down
      exposure: 1.1 / Math.pow(1 + v, 4),
      tables: { s_table: warpTable(v) },
      uniforms: {},
      readout: { warpSpeed: v },
    };
  },
};
