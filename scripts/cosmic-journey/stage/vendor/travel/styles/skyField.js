/**
 * A procedural sky sampled by DIRECTION, for the styles that bend light
 * (wormhole, warp): each pixel asks "where at infinity did this ray come
 * from?" and reads the sky there. Lensing conserves surface brightness, so
 * reading radiance at the bent direction is exactly right; a star near a
 * caustic is stretched into an arc, as it should be.
 *
 * Stars are blackbodies, so a Doppler factor D shifts their colour honestly.
 */
export const SKY_FIELD_GLSL = /* glsl */ `
vec3 sf_hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float sf_hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sf_noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sf_hash(i), sf_hash(i + vec3(1,0,0)), f.x), mix(sf_hash(i + vec3(0,1,0)), sf_hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sf_hash(i + vec3(0,0,1)), sf_hash(i + vec3(1,0,1)), f.x), mix(sf_hash(i + vec3(0,1,1)), sf_hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float sf_fbm(vec3 x) { return 0.5 * sf_noise(x) + 0.25 * sf_noise(x * 2.03) + 0.125 * sf_noise(x * 4.07) + 0.0625 * sf_noise(x * 8.11); }

// One layer of stars on a direction grid of size S; each cell may hold one star.
vec3 sf_starLayer(vec3 n, float S, float occupancy, float D, float pix, float seed) {
  vec3 p = n * S;
  vec3 cell = floor(p);
  vec3 h = sf_hash3(cell + seed);
  if (h.x > occupancy) return vec3(0.0);
  vec3 star = normalize(cell + 0.2 + 0.6 * sf_hash3(cell + seed + 17.0));
  float ang = acos(clamp(dot(n, star), -1.0, 1.0));
  float T = h.y < 0.06 ? 14000.0 + 16000.0 * h.z : h.y < 0.3 ? 6000.0 + 2500.0 * h.z : 3200.0 + 2400.0 * h.z;
  float mag = pow(h.z, 3.0);                       // a few bright, many faint
  float sigma = max(pix * 0.7, 0.0004);
  float psf = exp(-ang * ang / (2.0 * sigma * sigma));
  return (0.006 + 1.3 * mag) * psf * bb(D * T) / max(dot(bb(T), vec3(0.2126, 0.7152, 0.0722)), 1e-6);
}

// Our universe: a starfield with a faint galactic band of unresolved ~4300 K light.
vec3 sf_ourSky(vec3 n, float D, float pix) {
  vec3 c = sf_starLayer(n, 60.0, 0.55, D, pix, 0.0) + sf_starLayer(n, 160.0, 0.22, D, pix, 5.0) * 0.5;
  float lat = n.y * 0.86 + n.x * 0.5;              // a tilted band
  float band = exp(-lat * lat / (2.0 * 0.11 * 0.11)) * (0.5 + 0.5 * sf_noise(n * 9.0));
  c += 0.02 * band * bb(D * 4300.0) / max(dot(bb(4300.0), vec3(0.2126, 0.7152, 0.0722)), 1e-6);
  return c;
}

// The other universe: a warm nebula-filled sky with its own stars.
vec3 sf_otherSky(vec3 n, float D, float pix) {
  float f = sf_fbm(n * 2.2 + vec3(4.1, 1.7, 0.3));
  float g = sf_fbm(n * 6.0 + vec3(1.0, 9.0, 3.0));
  float neb = smoothstep(0.38, 0.8, f) * (0.55 + 0.45 * g);
  vec3 warm = bb(D * 3400.0) / max(dot(bb(3400.0), vec3(0.2126, 0.7152, 0.0722)), 1e-6);
  vec3 cool = bb(D * 9000.0) / max(dot(bb(9000.0), vec3(0.2126, 0.7152, 0.0722)), 1e-6);
  vec3 c = neb * (0.55 * warm + 0.08 * cool * smoothstep(0.6, 0.9, g));
  c += sf_starLayer(n, 70.0, 0.6, D, pix, 31.0) + sf_starLayer(n, 180.0, 0.45, D, pix, 47.0) * 0.5;
  return c;
}
`;
