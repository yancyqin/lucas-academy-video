/**
 * The corridor's two far-end skies (owner 2026-11-29): north E5, the island
 * universe; south Q3, spacetime woven from entanglement. Sky-only styles on
 * the travel contract, so the lab previews them and its equirect pass bakes
 * them into the 4096×2048 panoramas the corridor's sky sphere wears.
 */
import { SKY_FIELD_GLSL } from "./skyField.js";

/**
 * E5 — about 100 billion years from now. Accelerating expansion has carried
 * every other galaxy past the horizon, and the Milky Way and Andromeda have
 * merged into one big elliptical galaxy. The museum floats INSIDE it, off
 * centre: the whole sky is its stars, crowding into a smooth golden glow
 * toward the galaxy's middle and thinning away from it. Only old, cool stars
 * are left (the hot blue ones died long ago), so nothing is blue; there is no
 * disc and no band, and past the galaxy's edge there is simply nothing.
 *
 * The glow is the line-of-sight integral of a Hernquist profile; its light is
 * a ~4200 K blackbody, as an old stellar population's is.
 */
export const islandUniverse = {
  id: "island-universe",
  number: "E5",
  title: "Island universe",
  titleZh: "孤岛宇宙",
  defaults: { phi: 0, tbg: 0 },
  sky: /* glsl */ `
${SKY_FIELD_GLSL}
// old stars only: red dwarfs and orange giants, nothing hotter than ~5000 K
vec3 iu_starLayer(vec3 n, float S, float occupancy, float pix, float seed) {
  vec3 cell = floor(n * S);
  vec3 h = sf_hash3(cell + seed);
  if (h.x > occupancy) return vec3(0.0);
  vec3 star = normalize(cell + 0.2 + 0.6 * sf_hash3(cell + seed + 17.0));
  float ang = acos(clamp(dot(n, star), -1.0, 1.0));
  float T = h.y < 0.25 ? 4300.0 + 700.0 * h.z : 2900.0 + 900.0 * h.z;
  float sigma = max(pix * 0.7, 0.0004);
  float mag = pow(h.z, 3.2);
  return (0.004 + 0.9 * mag) * exp(-ang * ang / (2.0 * sigma * sigma)) * bb(T) / max(dot(bb(T), vec3(0.2126, 0.7152, 0.0722)), 1e-6);
}
vec3 travelSky(vec3 ro, vec3 rd) {
  float pix = sqrt(uPixOmega);
  // the galaxy's centre, 0.35 effective radii away, a little below the horizon
  vec3 toCentre = normalize(vec3(0.55, -0.18, -0.81));
  vec3 obs = -toCentre * 0.35;
  // flattened a little (E3): squash along the galaxy's own short axis
  vec3 axis = normalize(vec3(0.2, 1.0, 0.1));
  float a = 0.04;                                  // Hernquist scale, in effective radii
  float column = 0.0;
  const int N = 48;
  for (int i = 0; i < N; i++) {
    float u = (float(i) + 0.5) / float(N);
    float s = 6.0 * u * u;
    float ds = 6.0 * 2.0 * u / float(N);
    vec3 p = obs + rd * s;
    float along = dot(p, axis);
    vec3 q = p + axis * along * 0.35;              // stretch the short axis: an E3 shape
    float r = length(q) + 1e-3;
    column += ds / (r * pow(r + a, 3.0));
  }
  vec3 glow = 1.6e-5 * column * bb(4200.0) / max(dot(bb(4200.0), vec3(0.2126, 0.7152, 0.0722)), 1e-6);
  // resolved stars: denser toward the centre
  float toward = 0.5 + 0.5 * dot(rd, toCentre);
  vec3 stars = iu_starLayer(rd, 70.0, 0.25 + 0.55 * toward * toward, pix, 3.0)
             + iu_starLayer(rd, 190.0, 0.18 + 0.5 * toward * toward, pix, 9.0) * 0.45;
  return glow + stars;
}`,
  frame() {
    return { exposure: 1.0, uniforms: {}, readout: {} };
  },
};

/**
 * Q3 — the quantum universe (ER = EPR, Maldacena & Susskind 2013, a
 * conjecture): pairs of entangled particles joined by threads that pinch into
 * tiny wormhole throats, woven so densely that the threads ARE space. Drawn as
 * a fine Voronoi web on the sky (threads = cell edges), each thread glowing
 * from cyan at one end to gold at the other, a pinched bright throat at its
 * middle, and a bright pair of points where threads meet — on two scales, so
 * the web has depth. It deliberately looks like the cosmic web.
 */
export const entanglementFabric = {
  id: "entanglement-fabric",
  number: "Q3",
  title: "Entanglement fabric",
  titleZh: "纠缠织成的时空",
  defaults: { phi: 0, tbg: 0 },
  sky: /* glsl */ `
${SKY_FIELD_GLSL}
// Voronoi on the sphere: distance to the nearest edge, and where along it we are.
vec4 ef_voronoi(vec3 p) {
  vec3 cell = floor(p);
  float d1 = 1e9, d2 = 1e9;
  vec3 c1 = vec3(0.0), c2 = vec3(0.0);
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 k = cell + vec3(float(x), float(y), float(z));
    vec3 c = k + 0.15 + 0.7 * sf_hash3(k);
    float d = length(p - c);
    if (d < d1) { d2 = d1; c2 = c1; d1 = d; c1 = c; }
    else if (d < d2) { d2 = d; c2 = c; }
  }
  // along the edge between the two nearest seeds: 0 at one node, 1 at the other
  vec3 mid = 0.5 * (c1 + c2);
  vec3 e = normalize(cross(c2 - c1, p - mid) + 1e-6);
  float t = fract(dot(p, e) * 0.5 + sf_hash(c1 + c2) * 7.0);
  return vec4(d2 - d1, t, d1, sf_hash(c1 * 1.3 + c2 * 0.7));
}
vec3 ef_web(vec3 n, float scale, float width, float pix) {
  vec4 v = ef_voronoi(n * scale);
  float w = width + pix * scale * 0.8;
  // the thread pinches toward its middle: the throat of a tiny wormhole
  float pinch = mix(1.0, 0.35, exp(-pow((v.y - 0.5) / 0.12, 2.0)));
  float thread = exp(-pow(v.x / (w * pinch), 2.0));
  float throat = exp(-pow(v.x / (w * 0.6), 2.0)) * exp(-pow((v.y - 0.5) / 0.05, 2.0));
  vec3 cyan = vec3(0.35, 0.85, 1.0), gold = vec3(1.0, 0.75, 0.32);
  vec3 col = mix(cyan, gold, smoothstep(0.1, 0.9, v.y));
  // the entangled pair where threads meet: two bright points, one of each colour
  float node = exp(-pow(v.z / (0.05 + pix * scale), 2.0));
  return col * thread * (0.55 + 0.45 * v.w) + vec3(1.0, 0.95, 0.85) * throat * 1.6
    + mix(cyan, gold, step(0.5, v.w)) * node * 1.4;
}
vec3 travelSky(vec3 ro, vec3 rd) {
  float pix = sqrt(uPixOmega);
  vec3 near = ef_web(rd, 7.0, 0.018, pix);
  vec3 far = ef_web(normalize(rd + 0.07 * vec3(sf_noise(rd * 5.0), sf_noise(rd * 5.0 + 3.0), sf_noise(rd * 5.0 + 7.0))), 19.0, 0.02, pix) * 0.35;
  float haze = sf_fbm(rd * 3.0);
  vec3 bg = vec3(0.012, 0.016, 0.03) + vec3(0.03, 0.02, 0.06) * smoothstep(0.45, 0.85, haze);
  return bg + near * 0.9 + far;
}`,
  frame() {
    return { exposure: 1.0, uniforms: {}, readout: {} };
  },
};

export const FAR_END_SKIES = Object.freeze([islandUniverse, entanglementFabric]);
