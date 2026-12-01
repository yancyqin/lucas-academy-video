/**
 * T1 Today's universe (今日宇宙) — a pretend tour home: a galaxy cluster, our Local Group, the Milky Way, the Sun and
 * its planets, Earth. Owner 2026-11-30: 「加一段…现在的宇宙，星系团，银河系，太阳系航行的感觉，要漂亮，速度快一些；和主线共享」
 * — the museum's Space Travel rides it too, so it is written on the style contract (vendor/travel/styles/index.js)
 * and imports only physics.js and skyField.js (in the museum: "../physics.js" and "./skyField.js").
 *
 * What is pretend is the SPEED: the ride covers 54 million light-years in under a minute, a map zoom no ship can do
 * (the narration says so). The places are real:
 *   Virgo Cluster   54 Mly away at galactic (l, b) = (283.8°, +74.5°): ~400 galaxies, ellipticals crowding the
 *                   core round a giant elliptical (M87), spirals further out
 *   Local Group     Andromeda 2.54 Mly at (121.2°, −21.6°), Triangulum 2.73 Mly at (133.6°, −31.3°), the
 *                   Magellanic Clouds 163 and 200 kly, dozens of dwarf galaxies
 *   Milky Way       a barred spiral ~100,000 ly across; the Sun 26,700 ly from its centre, 65 ly above the plane, on
 *                   a minor arm (the Orion spur) between two major ones
 *   Solar System    the ecliptic's north pole at galactic (96.4°, +29.8°); the eight planets and the Moon at their
 *                   real distances and sizes, the axial tilts real
 * Virgo lies near the north galactic pole, so flying home from it comes down onto the Milky Way's face.
 *
 * Frame: light-years, the Sun at the origin; +Y the north galactic pole; the galactic centre toward −X; galactic
 * longitude 90° toward +Z. The ride is a nest of approaches: a cruise through the cluster, then each stop pulls the
 * path toward itself exponentially (distance ∝ e^(−k·e), e eased), so the zoom is even in log-distance and the
 * velocity never jumps. Brightness is set per layer, not in one physical exposure (no photograph shows the Sun,
 * Saturn and the Milky Way at once); colours are blackbodies.
 *
 * state: { progress 0 → 1 } (museum ride), or { tour: seconds into the TOUR_SECONDS ride } (the film retimes it).
 * frame(state).readout.stage names the stop, for the film's log.
 */
import { seededRandom } from "./vendor/travel/physics.js";
import { SKY_FIELD_GLSL } from "./vendor/travel/styles/skyField.js";

export const TOUR_SECONDS = 57;
const AU = 1 / 63241.077;          // light-years
const GAL_K = 128;                 // galaxies drawn in full each frame; the rest are point sprites
const NOISE_SIZE = 128;
const TILE = 40;                   // ly: the repeating tile of nearby stars (denser than real, so they stream past)
const N_STARS = 2600;

// ------------------------------------------------------------------------------------------------- vectors
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.sqrt(dot(a, a));
const norm = a => mul(a, 1 / len(a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp01 = x => Math.min(1, Math.max(0, x));
const ease = x => { const k = clamp01(x); return k * k * (3 - 2 * k); };
const nlerp = (a, b, k) => norm(add(mul(a, 1 - k), mul(b, k)));

/** World direction of galactic (l, b) in degrees. */
export function galDir(l, b) {
  const L = (l * Math.PI) / 180, B = (b * Math.PI) / 180;
  return [-Math.cos(B) * Math.cos(L), Math.sin(B), Math.cos(B) * Math.sin(L)];
}

// ------------------------------------------------------------------------------------------------- places
const SUN = [0, 0, 0];
const MW_CENTRE = [-26700, -65, 0];
const MW_RADIUS = 50e3;
/** World direction of an equatorial (J2000) position: RA in hours, Dec in degrees (IAU galactic rotation). */
export function eqDir(raH, decDeg) {
  const a = (raH * Math.PI) / 12, d = (decDeg * Math.PI) / 180;
  const x = Math.cos(d) * Math.cos(a), y = Math.cos(d) * Math.sin(a), z = Math.sin(d);
  const xg = -0.0548755604 * x - 0.8734370902 * y - 0.4838350155 * z;
  const yg = 0.4941094279 * x - 0.4448296300 * y + 0.7469822445 * z;
  const zg = -0.8676661490 * x - 0.1980763734 * y + 0.4559837762 * z;
  return [-xg, zg, yg];
}
const RA = (h, m, sec) => h + m / 60 + sec / 3600;
const DEC = (d, m, sec) => d + m / 60 + sec / 3600;     // the Virgo members are all north of the equator
/**
 * Virgo Cluster members by name, at their sky positions (J2000). A member's own distance is uncertain by about ±10%,
 * more than the cluster is deep, so the named ones sit within ±1.5 Mly of the cluster's 54 Mly (M49 heads the
 * southern subcluster, a little farther). [name, RA, Dec, Mly, kind (E elliptical, S0 lenticular, S spiral),
 * radius kly, axis ratio (E/S0) or inclination° (S)]. Markarian's Chain is M84, M86, NGC 4435/4438 ("the Eyes"),
 * NGC 4458, 4461, 4473, 4477.
 */
const VIRGO_NAMED = [
  ["M87", RA(12, 30, 49.4), DEC(12, 23, 28), 53.5, "E", 60, 0.92],
  ["M86", RA(12, 26, 11.7), DEC(12, 56, 46), 52.5, "E", 45, 0.7],
  ["M84", RA(12, 25, 3.7), DEC(12, 53, 13), 54.5, "E", 35, 0.88],
  ["NGC 4435", RA(12, 27, 40.5), DEC(13, 4, 44), 53.5, "S0", 15, 0.45],
  ["NGC 4438", RA(12, 27, 45.6), DEC(13, 0, 32), 53.5, "S", 25, 72],
  ["NGC 4458", RA(12, 28, 57.6), DEC(13, 14, 31), 53.0, "E", 8, 0.9],
  ["NGC 4461", RA(12, 29, 3.0), DEC(13, 11, 2), 53.5, "S0", 12, 0.4],
  ["NGC 4473", RA(12, 29, 48.9), DEC(13, 25, 46), 52.5, "E", 15, 0.55],
  ["NGC 4477", RA(12, 30, 2.2), DEC(13, 38, 11), 54.0, "S0", 15, 0.6],
  ["M49", RA(12, 29, 46.7), DEC(8, 0, 2), 55.5, "E", 60, 0.8],
  ["M60", RA(12, 43, 40.0), DEC(11, 33, 10), 54.5, "E", 40, 0.82],
  ["M59", RA(12, 42, 2.3), DEC(11, 38, 49), 52.5, "E", 25, 0.6],
  ["M89", RA(12, 35, 39.8), DEC(12, 33, 23), 52.5, "E", 25, 0.95],
  ["M58", RA(12, 37, 43.5), DEC(11, 49, 5), 55.0, "S", 40, 45],
  ["M90", RA(12, 36, 49.8), DEC(13, 9, 46), 53.0, "S", 50, 64],
  ["M88", RA(12, 31, 59.2), DEC(14, 25, 14), 52.0, "S", 60, 60],
  ["M91", RA(12, 35, 26.4), DEC(14, 29, 47), 55.0, "S", 45, 37],
  ["M98", RA(12, 13, 48.3), DEC(14, 54, 1), 52.0, "S", 70, 74],
  ["M99", RA(12, 18, 49.6), DEC(14, 24, 59), 53.0, "S", 40, 28],
  ["M100", RA(12, 22, 54.9), DEC(15, 49, 21), 54.5, "S", 55, 30],
  ["M61", RA(12, 21, 54.9), DEC(4, 28, 25), 54.0, "S", 50, 25],
].map(([name, ra, dec, mly, kind, rk, shape]) => ({ name, p: mul(eqDir(ra, dec), mly * 1e6), kind, R: rk * 1e3, shape }));
const named = n => VIRGO_NAMED.find(g => g.name === n).p;
const M87 = named("M87");
const M49 = named("M49");
const VIRGO = M87;                                     // M87 sits at the heart of the main subcluster
const CHAIN = mul(["M84", "M86", "NGC 4435", "NGC 4438", "NGC 4473"].reduce((a, n) => add(a, named(n)), [0, 0, 0]), 1 / 5);
const M31 = mul(galDir(121.17, -21.57), 2.54e6);
const M33 = mul(galDir(133.61, -31.33), 2.73e6);
const LMC = mul(galDir(280.47, -32.89), 163e3);
const SMC = mul(galDir(302.8, -44.3), 200e3);
const HOME = norm(mul(VIRGO, -1));                 // the way home from Virgo
const JET = (() => {
  const ra = RA(12, 30, 49.4), dec = DEC(12, 23, 28), e = 1e-4;
  const north = norm(sub(eqDir(ra, dec + e), eqDir(ra, dec - e)));
  const east = norm(sub(eqDir(ra + e / 15, dec), eqDir(ra - e / 15, dec)));
  const pa = (290 * Math.PI) / 180, inc = (17 * Math.PI) / 180;
  const sky = add(mul(north, Math.cos(pa)), mul(east, Math.sin(pa)));
  return norm(add(mul(sky, Math.sin(inc)), mul(HOME, Math.cos(inc))));
})();
const JET_LENGTH = 16e3;
const SIDE = norm(cross(HOME, [0, 0, 1]));
const SIDE2 = cross(HOME, SIDE);
const UP_TRIP = norm(sub([0, 0, 1], mul(HOME, HOME[2])));   // "up" for the trip, square to the way home

// The Solar System, in AU from the Sun (converted to ly where it meets the rest)
const EN = galDir(96.38, 29.81);                   // the ecliptic's north pole
const E1 = norm(cross(EN, [0, 1, 0]));
const E2 = cross(EN, E1);
const inbound = (() => { const u = sub(mul(HOME, -1), mul(EN, dot(mul(HOME, -1), EN))); return Math.atan2(dot(u, E2), dot(u, E1)); })();
const onOrbit = (a, lam) => add(mul(E1, a * Math.cos(lam)), mul(E2, a * Math.sin(lam)));
const tilted = (deg, az) => {
  const t = (deg * Math.PI) / 180;
  return norm(add(mul(EN, Math.cos(t)), mul(add(mul(E1, Math.cos(az)), mul(E2, Math.sin(az))), Math.sin(t))));
};
const KM = 1 / 1.495978707e8;                      // AU
// kind: 1 Mercury, 2 Venus, 3 Earth, 4 Moon, 5 Mars, 6 Jupiter, 7 Saturn, 8 Uranus, 9 Neptune
const BODIES = [
  { kind: 1, name: "Mercury", a: 0.387, R: 2439.7 * KM, lam: inbound - 2.0, tilt: 0.03, alb: [0.55, 0.52, 0.5] },
  { kind: 2, name: "Venus", a: 0.723, R: 6051.8 * KM, lam: inbound + 3.3, tilt: 177.4, alb: [0.95, 0.88, 0.7] },
  { kind: 3, name: "Earth", a: 1.0, R: 6371 * KM, lam: inbound + 2.2, tilt: 23.44, alb: [0.35, 0.5, 0.85] },
  { kind: 5, name: "Mars", a: 1.524, R: 3389.5 * KM, lam: inbound + 1.0, tilt: 25.19, alb: [0.85, 0.45, 0.25] },
  { kind: 6, name: "Jupiter", a: 5.203, R: 69911 * KM, lam: inbound - 0.9, tilt: 3.13, alb: [0.9, 0.8, 0.65] },
  { kind: 7, name: "Saturn", a: 9.537, R: 58232 * KM, lam: inbound + 0.25, tilt: 26.73, alb: [0.92, 0.84, 0.62] },
  { kind: 8, name: "Uranus", a: 19.19, R: 25362 * KM, lam: inbound + 4.0, tilt: 97.77, alb: [0.65, 0.88, 0.92] },
  { kind: 9, name: "Neptune", a: 30.07, R: 24622 * KM, lam: inbound - 2.6, tilt: 28.32, alb: [0.35, 0.5, 0.98] },
];
// The last view looks at Earth with our galaxy's centre ~8° beside it (its bulge and dust rift behind the planet), so
// Earth is placed on its orbit where that view sees it about half lit (Sun ~80° off the line of sight).
const FINAL_LOOK = norm(add(norm(MW_CENTRE), [0, 0.06, 0.14]));
{
  const E = BODIES.find(b => b.kind === 3);
  const ed = mul(FINAL_LOOK, -1);                              // Earth → camera
  const A = dot(E1, ed), B = dot(E2, ed), R = Math.hypot(A, B), phi = Math.atan2(B, A);
  const w = Math.acos(Math.max(-1, Math.min(1, -Math.cos((80 * Math.PI) / 180) / R)));   // −(A cos λ + B sin λ) = cos 80°
  // of the two places, the one on Saturn's side of the Sun, so the run in from Saturn does not graze the Sun
  const S = BODIES.find(b => b.kind === 7);
  const toward = lam => Math.cos(lam - S.lam);
  E.lam = [phi + w, phi - w].sort((x, y) => toward(y) - toward(x))[0];
}
for (const b of BODIES) {
  b.pos = onOrbit(b.a, b.lam);
  b.axis = tilted(b.tilt, b.lam + 0.7);
}
const EARTH = BODIES.find(b => b.kind === 3);
const SATURN = BODIES.find(b => b.kind === 7);
const SUN_R = 696000 * KM;

// Where the camera stops in the Solar System (AU from the Sun)
const SATURN_VIEW = (() => {
  const toSun = norm(mul(SATURN.pos, -1));
  const across = norm(cross(SATURN.axis, toSun));
  return add(SATURN.pos, mul(norm(add(add(mul(toSun, 0.28), mul(SATURN.axis, 0.36)), mul(across, 0.9))), 2.7e-3));
})();
const EARTH_DIR = mul(FINAL_LOOK, -1);                         // from Earth toward the camera (see FINAL_LOOK)
const EARTH_VIEW = add(EARTH.pos, mul(EARTH_DIR, 0.02));
const EARTH_CLOSE = add(EARTH.pos, mul(EARTH_DIR, 0.001));
BODIES.push({
  kind: 4, name: "Moon", R: 1737.4 * KM, tilt: 6.7, alb: [0.55, 0.54, 0.52],
  pos: add(EARTH.pos, mul(norm(add(add(mul(EARTH_DIR, -0.86), mul(norm(cross(EN, EARTH_DIR)), 0.42)), mul(EN, 0.22))), 384400 * KM)),
  axis: tilted(6.7, 0),
});

// ------------------------------------------------------------------------------------------------- the ride
/** The cruise: a Hermite spline through timed waypoints. It starts outside the cluster on its far side (the whole
 * swarm in view), dives through Markarian's Chain, passes M87 at ~150 kly with its jet beside us (pointing, like us,
 * roughly home), and leaves toward home; after the last waypoint it runs straight on. */
const chainSide = norm(cross(norm(sub(M87, CHAIN)), HOME));
const WAYPOINTS = [
  [0.0, add(add(CHAIN, mul(HOME, -6.0e6)), add(mul(SIDE, 2.2e6), mul(SIDE2, 0.9e6)))],
  [5.0, add(add(CHAIN, mul(HOME, -1.6e6)), add(mul(SIDE, 0.55e6), mul(SIDE2, 0.25e6)))],
  [8.3, add(CHAIN, add(mul(chainSide, 0.28e6), mul(HOME, -0.15e6)))],
  [11.3, add(M87, add(mul(norm(cross(JET, chainSide)), 0.15e6), mul(HOME, 0.02e6)))],
  [14.0, add(add(M87, mul(HOME, 2.3e6)), mul(SIDE, 0.25e6))],
];
const A_SECONDS = 14;
function cruise(tau) {
  const W = WAYPOINTS;
  const tan = i => {
    const a = W[Math.max(0, i - 1)], b = W[Math.min(W.length - 1, i + 1)];
    return mul(sub(b[1], a[1]), 1 / (b[0] - a[0]));
  };
  if (tau >= W[W.length - 1][0]) return add(W[W.length - 1][1], mul(tan(W.length - 1), tau - W[W.length - 1][0]));
  if (tau <= 0) return add(W[0][1], mul(tan(0), tau));
  let i = 0;
  while (tau > W[i + 1][0]) i += 1;
  const [t0, p0] = W[i], [t1, p1] = W[i + 1];
  const h = t1 - t0, u = (tau - t0) / h;
  const m0 = mul(tan(i), h), m1 = mul(tan(i + 1), h);
  const u2 = u * u, u3 = u2 * u;
  return add(add(mul(p0, 2 * u3 - 3 * u2 + 1), mul(m0, u3 - 2 * u2 + u)), add(mul(p1, -2 * u3 + 3 * u2), mul(m1, u3 - u2)));
}
const cruiseDir = tau => norm(sub(cruise(tau + 0.05), cruise(tau - 0.05)));

const FROM_MW_TO_M31 = norm(sub(M31, MW_CENTRE));
const M31_SIDE = norm(cross(FROM_MW_TO_M31, [0, 1, 0]));
// beyond Andromeda, a little to one side: Andromeda fills the view, our own galaxy small behind it (~20° apart)
const M31_VIEW = tau => add(add(M31, mul(FROM_MW_TO_M31, 330e3)), mul(M31_SIDE, 210e3 + 1.5e3 * tau));
const M31_LOOK = add(mul(M31, 0.88), mul(MW_CENTRE, 0.12));
// our galaxy from below its disc, from Andromeda's side
const MW_VIEW = add(add(MW_CENTRE, [8e3, 0, 0]), mul(norm(add(mul(FROM_MW_TO_M31, 0.45), [0, -0.89, 0])), 140e3));
// 30 ly from the Sun on the anticentre side, a little below the plane: the Sun is one star among many, with the
// glow of the galactic centre and its dust lanes behind it
const STAR_DIR = norm([1, -0.15, 0.75]);
const STAR_VIEW = mul(STAR_DIR, 30);

/** Each stop: when it starts pulling (s), for how long, its target, what to look at, and k = ln(start/end scale). */
const STOPS = [
  { name: "andromeda", at: 13.5, dur: 6.0, k: 6.9, target: M31_VIEW, look: () => M31_LOOK, lookAt: 12.5, lookDur: 3.5 },
  { name: "milky-way", at: 19.5, dur: 8.0, k: 5.3, target: () => MW_VIEW, look: () => add(MW_CENTRE, [6e3, 0, 0]), lookDur: 4.5 },
  { name: "sun", at: 27.5, dur: 5.0, k: 10.8, target: () => STAR_VIEW, look: () => SUN, lookDur: 3, up: [0, 1, 0] },
  { name: "saturn", at: 34.0, dur: 4.0, k: 20.7, target: () => mul(SATURN_VIEW, AU), look: () => mul(SATURN.pos, AU), lookDur: 3.0, solar: true },
  // The look turns from Saturn to Earth (~106°) while the ship is still parked at Saturn, and the pull starts only once
  // it is done (lookAt + lookDur = at). Leaving 2.7e-3 AU from Saturn for a 9-AU leg, the approach law moves the ship
  // e-folds of Saturn's distance per frame at the start, so a look still blended toward Saturn swung after it (81° in
  // one frame) and flipped through the nlerp's antipode (161°) when the two looks were opposite (owner 2026-12-01 on
  // v7, 9:27: 「镜头好像忽然转了一下很快，不平滑」). The turn's peak is now ~3° per film frame, as fast as the approved
  // swing onto Earth at the end of the leg; Saturn is held ~1.2 s before it; Earth is still a dot at 44 s ("that little
  // blue dot", ~0.2 AU, drawn as a point) and as near as before from 45 s on. Was at 40.5, dur 5.5, k 7.7, lookAt 39.0
  // lookDur 4.0.
  { name: "earth", at: 41.5, dur: 5.0, k: 7.4, target: () => mul(EARTH_VIEW, AU), look: () => mul(EARTH.pos, AU), lookAt: 38.5, lookDur: 3.0, solar: true },
  { name: "home", at: 45.5, dur: 10.5, k: 2.8, target: () => mul(EARTH_CLOSE, AU), look: () => mul(EARTH.pos, AU), lookDur: 8, solar: true },
];
const approach = (e, k) => (Math.exp(k * (1 - e)) - 1) / (Math.exp(k) - 1);

function rideAt(tau) {
  let p = cruise(tau);
  for (const s of STOPS) {
    const e = ease((tau - s.at) / s.dur);
    if (e <= 0) continue;
    const target = s.target(tau);
    p = add(target, mul(sub(p, target), approach(e, s.k)));
  }
  if (tau > 50) p = add(p, mul(norm(cross(EN, EARTH_DIR)), (tau - 50) * 1.6e-6 * AU));
  // where to look: along the cruise (a glance at M87 on the way past), then at each stop's subject in turn
  let look = cruiseDir(tau);
  const toM87 = norm(sub(M87, p));
  // the whole cluster first (its heart, M87), then along the dive with an eye on M87, which slides past
  look = nlerp(look, toM87, 1 - 0.45 * ease((tau - 4.5) / 4.5) - 0.45 * ease((tau - 10.6) / 1.6));
  let up0 = UP_TRIP;
  let solar = 0;
  let stage = "cluster";
  for (const s of STOPS) {
    const w = ease((tau - (s.lookAt ?? s.at)) / s.lookDur);
    if (w <= 0) continue;
    look = nlerp(look, norm(sub(s.look(tau), p)), w);
    up0 = nlerp(up0, s.up ?? (s.solar ? EN : up0), w);
    if (s.solar) solar = Math.max(solar, w);
    if (tau >= s.at) stage = s.name;
  }
  const right = norm(cross(look, up0));
  const up = cross(right, look);
  return { p, look, right, up, stage, solar };
}

// ------------------------------------------------------------------------------------------------- galaxies
const sub2 = sub;
function gauss(rand) {
  return Math.sqrt(-2 * Math.log(Math.max(rand(), 1e-12))) * Math.cos(2 * Math.PI * rand());
}
function randomDir(rand) {
  const z = 2 * rand() - 1, a = 2 * Math.PI * rand(), s = Math.sqrt(1 - z * z);
  return [s * Math.cos(a), z, s * Math.sin(a)];
}
let cachedGalaxies = null;
function galaxies() {
  if (cachedGalaxies) return cachedGalaxies;
  const rand = seededRandom(5401);
  // points along the ride, to keep every galaxy off the camera's path
  const path = [];
  for (let t = 0; t <= TOUR_SECONDS; t += 0.05) path.push(rideAt(t).p);
  const clear = (p, R) => path.every(q => len(sub(p, q)) > 2.2 * R + 2e3);
  const list = [];
  const push = g => { if (clear(g.p, g.R)) list.push(g); };
  const place = g => list.push(g);                    // named galaxies: where they are (the ride keeps clear of them)
  const spiral = (p, R, n, extra = {}) => ({ p, R, n, type: 0, T: 8500 + 4000 * rand(), bright: 1, seed: rand(), shape: 0.2 + 0.18 * rand(), ...extra });
  const elliptical = (p, R, n, extra = {}) => ({ p, R, n, type: 1, T: 4000 + 600 * rand(), bright: 1, seed: rand(), shape: 0.55 + 0.45 * rand(), ...extra });
  const dwarf = (p, R, T, bright, type = 2) => ({ p, R, n: randomDir(rand), type, T, bright, seed: rand(), shape: 1 });

  // the Virgo Cluster: its named members where they are, then a King-like crowd round M87 and a smaller one round
  // M49 (the southern subcluster): ~350 bright members, ellipticals and lenticulars crowding the core, spirals
  // farther out, and ~1,100 faint dwarf ellipticals (most of a cluster's members, little of its light)
  for (const g of VIRGO_NAMED) {
    const los = norm(g.p);
    const big = ["M87", "M49", "M86", "M60"].includes(g.name) ? 1.35 : 1.0;
    if (g.kind === "S") {
      const across = norm(cross(los, randomDir(rand)));
      const i = (g.shape * Math.PI) / 180;
      place(spiral(g.p, g.R, norm(add(mul(los, Math.cos(i)), mul(across, Math.sin(i)))), { bright: 1.1, shape: g.name === "NGC 4438" ? 0.42 : 0.22 + 0.1 * rand() }));
    } else {
      place(elliptical(g.p, g.R, randomDir(rand), { bright: big * (g.kind === "S0" ? 0.9 : 1.0), shape: g.shape, T: 4100 + 300 * rand() }));
    }
  }
  const king = (centre, rc, rmax) => {
    const u = (rmax / rc) ** 2 / (1 + (rmax / rc) ** 2) * rand();
    return add(centre, mul(randomDir(rand), rc * Math.sqrt(u / (1 - u))));
  };
  for (let i = 0; i < 350; i += 1) {
    const sub = rand() < 0.16;
    const p = sub ? king(M49, 0.45e6, 2.2e6) : king(M87, 0.8e6, 4.5e6);
    const r = len(sub2(p, sub ? M49 : M87));
    const roll = rand();
    if (roll < 0.1 + 0.6 * Math.exp(-r / 1.1e6)) push(elliptical(p, 7e3 + 30e3 * Math.pow(rand(), 3), randomDir(rand)));
    else if (roll < 0.25 + 0.6 * Math.exp(-r / 1.1e6)) push(elliptical(p, 8e3 + 14e3 * rand(), randomDir(rand), { shape: 0.3 + 0.3 * rand(), bright: 0.9 }));
    else push(spiral(p, 14e3 + 40e3 * Math.pow(rand(), 2), randomDir(rand)));
  }
  for (let i = 0; i < 1100; i += 1) {
    const p = rand() < 0.15 ? king(M49, 0.6e6, 2.5e6) : king(M87, 1.0e6, 5e6);
    push(dwarf(p, 2e3 + 4.5e3 * Math.pow(rand(), 2), 4800 + 800 * rand(), 0.3 + 0.3 * rand()));
  }
  // the field between, uniform in a sphere spanning home to Virgo; none inside the Local Group or the cluster
  const fieldCentre = mul(VIRGO, 0.5);
  for (let i = 0; i < 2600; i += 1) {
    const p = add(fieldCentre, mul(randomDir(rand), 34e6 * Math.cbrt(rand())));
    if (len(p) < 4e6 || len(sub(p, VIRGO)) < 4.5e6) continue;
    if (rand() < 0.7) push(spiral(p, 12e3 + 40e3 * Math.pow(rand(), 2), randomDir(rand)));
    else push(elliptical(p, 8e3 + 26e3 * Math.pow(rand(), 3), randomDir(rand)));
  }
  // a corridor along the zoom home, so galaxies stream past (the field's own density, sampled where we fly)
  for (let i = 0; i < 700; i += 1) {
    const along = 10e6 + (len(VIRGO) - 14.5e6) * rand();
    const p = add(add(mul(HOME, -along), mul(randomDir(rand), 2.6e6 * Math.sqrt(rand()))), [0, 0, 0]);
    if (rand() < 0.7) push(spiral(p, 12e3 + 40e3 * Math.pow(rand(), 2), randomDir(rand)));
    else push(elliptical(p, 8e3 + 26e3 * Math.pow(rand(), 3), randomDir(rand)));
  }
  // the Local Group
  const toM31 = norm(M31);
  place(spiral(M31, 105e3, norm(add(mul(norm(cross(toM31, [0, 1, 0])), 0.97), mul(toM31, 0.23))), { bright: 1.15, T: 9500, shape: 0.22, seed: 0.31 }));
  const toM33 = norm(M33);
  place(spiral(M33, 30e3, norm(add(mul(toM33, 0.8), mul(norm(cross(toM33, [1, 0, 0])), 0.6))), { bright: 0.9, T: 11000, shape: 0.36, seed: 0.77 }));
  place(elliptical(add(M31, mul(M31_SIDE, 16e3)), 4e3, randomDir(rand), { bright: 1.0, shape: 0.8, T: 4300 }));      // M32
  place(elliptical(add(add(M31, mul(M31_SIDE, -38e3)), [0, 30e3, 0]), 9e3, randomDir(rand), { bright: 0.6, shape: 0.6, T: 4500 })); // M110
  place(dwarf(LMC, 15e3, 9000, 0.9, 3));
  place(dwarf(SMC, 8e3, 9500, 0.7, 3));
  for (let i = 0; i < 36; i += 1) {
    const host = i % 2 ? M31 : MW_CENTRE;
    const p = add(host, mul(randomDir(rand), 0.15e6 + 1.1e6 * rand()));
    push(dwarf(p, 1.5e3 + 4e3 * rand(), 4600 + 800 * rand(), 0.55));
  }
  cachedGalaxies = list;
  return list;
}

/** Point data: galaxies (kind 0), the Milky Way as a point from afar (kind 2), nearby stars in a tile (kind 1). */
let cachedPoints = null;
function pointData() {
  if (cachedPoints) return cachedPoints;
  const gs = galaxies();
  const out = new Float32Array((gs.length + 1 + N_STARS) * 7);
  let i = 0;
  const put = (x, y, z, T, lum, kind, size) => { out.set([x, y, z, T, lum, kind, size], i * 7); i += 1; };
  for (const g of gs) {
    const typeLight = g.type === 1 ? 1.4 : g.type === 0 ? 1.0 : 0.6;
    put(g.p[0] / 1e3, g.p[1] / 1e3, g.p[2] / 1e3, g.type === 1 ? g.T : g.type === 0 ? 8000 : g.T, g.bright * typeLight * (g.R / 1e3) ** 2, 0, g.R / 1e3);
  }
  put(MW_CENTRE[0] / 1e3, MW_CENTRE[1] / 1e3, MW_CENTRE[2] / 1e3, 6200, 1.2 * (MW_RADIUS / 1e3) ** 2, 2, MW_RADIUS / 1e3);
  const rand = seededRandom(1957);
  for (let n = 0; n < N_STARS; n += 1) {
    // none within 1.5 ly of the Sun's own place in the tile: the Sun is drawn by the sky
    let x, y, z;
    do { x = rand(); y = rand(); z = rand(); } while (Math.hypot(Math.min(x, 1 - x), Math.min(y, 1 - y), Math.min(z, 1 - z)) * TILE < 1.5);
    const h = rand();
    const T = h < 0.05 ? 12000 + 15000 * rand() : h < 0.25 ? 6000 + 2500 * rand() : 3100 + 2600 * rand();
    put(x, y, z, T, 0.04 + 6 * Math.pow(rand(), 4), 1, 0);
  }
  cachedPoints = out;
  return out;
}

// ------------------------------------------------------------------------------------------------- noise volume
let cachedNoise = null;
function noiseVolume() {
  if (cachedNoise) return cachedNoise;
  const N = NOISE_SIZE;
  const rand = seededRandom(2611);
  const octaves = [[8, 0.5], [16, 0.25], [32, 0.15], [64, 0.1]].map(([g, amp]) => {
    const lat = new Float32Array(g * g * g);
    for (let i = 0; i < lat.length; i += 1) lat[i] = rand();
    return { g, amp, lat };
  });
  const smooth = t => t * t * (3 - 2 * t);
  const data = new Uint8Array(N * N * N);
  let i = 0;
  for (let z = 0; z < N; z += 1) for (let y = 0; y < N; y += 1) for (let x = 0; x < N; x += 1) {
    let v = 0;
    for (const { g, amp, lat } of octaves) {
      const fx = (x / N) * g, fy = (y / N) * g, fz = (z / N) * g;
      const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
      const tx = smooth(fx - ix), ty = smooth(fy - iy), tz = smooth(fz - iz);
      const at = (a, b, c) => lat[((c % g) * g + (b % g)) * g + (a % g)];
      const l = (a, b, c) => at(ix + a, iy + b, iz + c);
      const x00 = l(0, 0, 0) + (l(1, 0, 0) - l(0, 0, 0)) * tx, x10 = l(0, 1, 0) + (l(1, 1, 0) - l(0, 1, 0)) * tx;
      const x01 = l(0, 0, 1) + (l(1, 0, 1) - l(0, 0, 1)) * tx, x11 = l(0, 1, 1) + (l(1, 1, 1) - l(0, 1, 1)) * tx;
      const y0 = x00 + (x10 - x00) * ty, y1 = x01 + (x11 - x01) * ty;
      v += amp * (y0 + (y1 - y0) * tz);
    }
    data[i] = Math.round(Math.min(1, Math.max(0, (v - 0.5) * 2.2 + 0.5)) * 255);
    i += 1;
  }
  cachedNoise = { size: N, data, mipmaps: true };
  return cachedNoise;
}

// ------------------------------------------------------------------------------------------------- GLSL
const SKY = /* glsl */ `
uniform sampler3D s_noise;
uniform highp sampler2D s_gal;
uniform highp sampler2D s_sol;
uniform vec3 s_Rx;
uniform vec3 s_Ry;
uniform vec3 s_Rz;
uniform vec3 s_mw;          // camera relative to the Milky Way's centre, kly
uniform vec4 s_w;           // x: galaxy cut (rad), y: Milky Way weight, z: planets' weight, w: the Sun's weight
uniform vec4 s_gain;        // galaxies, Milky Way, Sun, planets
uniform vec4 s_icl;         // the Virgo Cluster's diffuse light: its centre from the camera (kly), core radius (kly)
uniform float s_iclA;
uniform vec4 s_jetA;        // M87's jet: its base from the camera (kly), brightness
uniform vec4 s_jetB;        // its end from the camera (kly), width (kly)
uniform float s_deep;       // the faint distant galaxies everywhere
${SKY_FIELD_GLSL}
vec3 tu_lum(float T) { vec3 c = bb(T); return c / max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-6); }
float tu_n(vec3 p) { return texture(s_noise, p).r; }

// ---- a galaxy from the table, drawn in full
vec3 tu_galaxy(vec3 d, int i, float cut) {
  vec4 A = texelFetch(s_gal, ivec2(0, i), 0);    // centre from the camera (kly), radius (kly)
  if (A.w <= 0.0) return vec3(0.0);
  vec4 B = texelFetch(s_gal, ivec2(1, i), 0);    // disc normal / axis, type
  vec4 C = texelFetch(s_gal, ivec2(2, i), 0);    // colour T, brightness, seed, shape
  float dist = length(A.xyz);
  float Rb = A.w * 1.35;
  float cc = dot(d, A.xyz) / dist;
  if (dist > Rb && cc < sqrt(1.0 - (Rb / dist) * (Rb / dist))) return vec3(0.0);
  float fadeIn = smoothstep(0.55 * cut, 0.85 * cut, A.w / dist);   // the point sprite hands over to the full drawing
  float tc = max(dot(A.xyz, d), 0.0);
  vec3 off = d * tc - A.xyz;
  vec3 n = B.xyz;
  float seed = C.z;
  vec3 col = vec3(0.0);
  if (B.w < 0.5) {
    float b = length(off) / A.w;
    col += tu_lum(4800.0) * 3.0 * exp(-pow(b / 0.045, 0.85));
    float dn = dot(d, n);
    if (abs(dn) > 1e-5) {
      float t = dot(A.xyz, n) / dn;
      if (t > 0.0) {
        vec3 q3 = d * t - A.xyz;
        vec3 e1 = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
        vec3 e2 = cross(n, e1);
        vec2 q = vec2(dot(q3, e1), dot(q3, e2)) / A.w;
        float r = length(q);
        if (r < 1.35) {
          float th = atan(q.y, q.x) + seed * 6.2831853;
          float phase = th - log(max(r, 0.03) / 0.15) / tan(C.w);
          float arm = pow(0.5 + 0.5 * cos(2.0 * phase), 4.0);
          float armIn = pow(0.5 + 0.5 * cos(2.0 * phase + 0.55), 7.0);
          vec3 tex = vec3(q * 0.22, seed * 3.7);
          float clump = tu_n(tex) * (0.55 + 0.9 * tu_n(tex * 3.1 + 0.37));
          float disc = exp(-r / 0.27) * smoothstep(1.3, 0.75, r);
          float inner = exp(-pow(r / 0.11, 1.4));
          float armL = arm * disc * smoothstep(0.07, 0.24, r) * (0.3 + 1.3 * clump);
          float dust = armIn * disc * smoothstep(0.05, 0.2, r) * smoothstep(0.42, 0.68, tu_n(tex * 1.9 + 0.11));
          float hii = smoothstep(0.6, 0.8, tu_n(vec3(q * 2.4, seed * 5.1))) * arm * disc * 1.3;
          vec3 light = tu_lum(5300.0) * (0.35 * disc + 0.9 * inner) + tu_lum(C.x) * 1.1 * armL + vec3(1.0, 0.36, 0.56) * hii;
          float slant = min(1.0 / abs(dn), 7.0);
          col = col * (1.0 - 0.55 * dust) + light * (1.0 - 0.75 * dust) * slant * 0.55;
        }
      }
    }
  } else if (B.w < 1.5) {
    float along = dot(off, n);
    vec3 perp = off - n * along;
    float b = length(perp + n * (along / C.w)) / A.w;
    float I = pow(1.0 + pow(b / 0.03, 2.0), -1.15) * smoothstep(1.0, 0.35, b);
    col = tu_lum(C.x) * I * 3.2 * (0.9 + 0.2 * tu_n(off / A.w * 0.3 + seed));
  } else {
    float b = length(off) / A.w;
    vec3 o = off / A.w;
    if (B.w < 2.5) {                                        // a dwarf spheroidal: faint, smooth, old
      col = tu_lum(C.x) * exp(-b * b / 0.12) * 0.22;
    } else {                                               // an irregular: lumpy, blue, star-forming
      float lump = 0.45 + 0.9 * tu_n(o * 0.12 + seed) * (0.7 + 0.6 * tu_n(o * 0.4 + seed + 0.5));
      float knots = smoothstep(0.66, 0.82, tu_n(o * 0.7 + seed + 0.21));
      col = (tu_lum(C.x) * 0.55 + vec3(1.0, 0.36, 0.56) * 0.5 * knots) * exp(-b * b / 0.2) * lump * 0.45;
    }
  }
  return col * C.y * fadeIn;
}

// ---- the cluster's own glow: stars between the galaxies, concentrated toward M87 (density ∝ (1 + r²/rc²)⁻²; its
// column from the camera on, in closed form, in units of rc), so it is a halo seen from outside, not a fog inside
vec3 tu_icl(vec3 d) {
  if (s_iclA <= 0.0) return vec3(0.0);
  vec3 c = s_icl.xyz;
  float rc = s_icl.w;
  float s0 = dot(c, d);
  float b2 = max(dot(c, c) - s0 * s0, 0.0);
  float q2 = rc * rc + b2, q = sqrt(q2);
  float column = pow(rc, 3.0) * (0.7853982 / (q2 * q) + s0 / (2.0 * q2 * (q2 + s0 * s0)) + atan(s0 / q) / (2.0 * q2 * q));
  return tu_lum(4600.0) * s_iclA * column;
}
// ---- M87's jet: a thin blue-white line of knots from its core (synchrotron light)
float tu_knot(float u, float c, float w) { return exp(-pow((u - c) / w, 2.0)); }
vec3 tu_jet(vec3 d, float pix) {
  if (s_jetA.w <= 0.0) return vec3(0.0);
  vec3 a = s_jetA.xyz, ab = s_jetB.xyz - s_jetA.xyz;
  float b = dot(d, ab), cc = dot(ab, ab), dd = -dot(d, a), e = -dot(ab, a);
  float den = cc - b * b;
  float u = den > 1e-9 ? clamp((e - b * dd) / den, 0.0, 1.0) : 0.0;
  vec3 q = a + ab * u;
  float t = max(dot(d, q), 0.0);
  if (t <= 0.0) return vec3(0.0);
  float dist = length(q - d * t);
  float w = max(s_jetB.w, t * pix * 0.9);
  float knots = 0.3 + 0.8 * tu_knot(u, 0.05, 0.025) + 0.5 * tu_knot(u, 0.22, 0.03) + 0.6 * tu_knot(u, 0.42, 0.04)
              + 1.1 * tu_knot(u, 0.72, 0.05) + 0.9 * tu_knot(u, 0.84, 0.03) + 0.6 * tu_knot(u, 0.93, 0.025);
  return vec3(0.62, 0.8, 1.0) * s_jetA.w * knots * smoothstep(1.0, 0.92, u) * exp(-pow(dist / w, 2.0)) * (s_jetB.w / w);
}
// ---- galaxies too far to resolve: faint fuzzy points, warm and blue, in every direction
vec3 tu_deep(vec3 n, float pix) {
  vec3 col = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float S = k == 0 ? 70.0 : 150.0;
    vec3 cell = floor(n * S);
    vec3 h = sf_hash3(cell + 401.0 + float(k) * 37.0);
    if (h.x > (k == 0 ? 0.14 : 0.1)) continue;
    vec3 g = normalize(cell + 0.2 + 0.6 * sf_hash3(cell + 17.0 + float(k)));
    float ang = acos(clamp(dot(n, g), -1.0, 1.0));
    float sig = pix * (0.9 + 0.6 * h.y);
    col += (0.0015 + 0.02 * pow(h.y, 3.0)) * exp(-ang * ang / (2.0 * sig * sig)) * tu_lum(mix(3800.0, 9000.0, h.z));
  }
  return col;
}

// ---- the Milky Way, a volume: old stars, bar and bulge, young blue arms, pink nebulae, dust
vec3 tu_milkyWay(vec3 d, out float trans, float pix) {
  trans = 1.0;
  vec3 o = s_mw;
  const float H = 6.0, RMAX = 52.0;
  float t0 = 0.0, t1 = 1e9;
  if (abs(d.y) > 1e-7) {
    float ta = (-H - o.y) / d.y, tb = (H - o.y) / d.y;
    t0 = max(t0, min(ta, tb)); t1 = min(t1, max(ta, tb));
  } else if (abs(o.y) > H) return vec3(0.0);
  float a = dot(d.xz, d.xz), b = dot(o.xz, d.xz), c = dot(o.xz, o.xz) - RMAX * RMAX;
  float disc = b * b - a * c;
  if (a < 1e-12 || disc < 0.0) { if (c > 0.0) return vec3(0.0); }
  else { float sq = sqrt(disc); t0 = max(t0, (-b - sq) / a); t1 = min(t1, (-b + sq) / a); }
  if (t1 <= t0) return vec3(0.0);
  bool inside = abs(o.y) < H && c < 0.0;
  float span = t1 - t0;
  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  const int N = 104;
  vec3 L = vec3(0.0);
  float T = 1.0, column = 0.0;
  float phSun = -log(26.7 / 13.0) / tan(0.21);
  for (int i = 0; i < N; i++) {
    float u0 = (float(i) + jitter) / float(N), u1 = (float(i) + 1.0 + jitter) / float(N);
    float s = inside ? t0 + span * u0 * u0 * u0 : t0 + span * u0;
    float ds = inside ? span * (u1 * u1 * u1 - u0 * u0 * u0) : span / float(N);
    vec3 p = o + d * s;
    float r = length(p.xz), z = abs(p.y);
    float th = atan(p.z, p.x);
    float ph = th - log(max(r, 0.6) / 13.0) / tan(0.21) - phSun;   // 0 on the Sun's spur
    float major = pow(0.5 + 0.5 * cos(2.0 * ph + 1.5708), 5.0);
    float minor = pow(0.5 + 0.5 * cos(2.0 * ph), 9.0) * 0.5;
    float arms = (major + minor) * smoothstep(2.5, 5.5, r);
    float armIn = pow(0.5 + 0.5 * cos(2.0 * ph + 1.5708 + 0.45), 9.0) * smoothstep(2.5, 5.5, r);
    float ca = cos(0.47), sa = sin(0.47);
    vec2 bp = vec2(ca * p.x - sa * p.z, sa * p.x + ca * p.z);
    float bar = exp(-pow(bp.x / 3.6, 2.0) - pow(bp.y / 1.25, 2.0) - pow(p.y / 1.0, 2.0));
    float bulge = exp(-length(vec3(p.x, p.y / 0.65, p.z)) / 0.5);
    float old = exp(-r / 3.3) * (exp(-z / 0.9) + 0.12 * exp(-z / 2.8));
    vec3 tex = p * 0.045;
    float clump = tu_n(tex) * (0.5 + tu_n(p * 0.21 + 0.3));
    float young = arms * exp(-r / 6.5) * exp(-z / 0.25) * (0.2 + 1.6 * clump);
    // dust: about half a magnitude of extinction per thousand light-years in the plane near the Sun (more inward),
    // in patches, so the far inner galaxy is hidden and the band is the nearer star clouds, split by dark lanes
    float dust = (0.55 + 1.2 * armIn + 0.4 * arms) * exp(-(r - 26.7) / 12.0) * smoothstep(1.2, 3.5, r) * exp(-z / 0.22)
               * smoothstep(0.3, 0.7, tu_n(tex * 1.7 + 0.53) * (0.6 + 0.8 * tu_n(p * 0.33)));
    float hii = pow(max(tu_n(p * 0.28 + 0.71) - 0.58, 0.0) * 2.4, 3.0) * arms * exp(-z / 0.15) * exp(-r / 9.0) * 6.0
              * smoothstep(0.08, 0.8, s);
    vec3 em = tu_lum(4300.0) * (old + 1.8 * bar + 3.5 * bulge) + tu_lum(12000.0) * 1.7 * young + vec3(1.0, 0.35, 0.55) * hii;
    L += T * em * ds;
    column += (old + young) * ds;
    T *= exp(-1.3 * dust * ds);
    if (T < 0.004) break;
  }
  trans = T;
  // the disc is made of stars: a sparkle where it is bright (unresolved from afar, resolved from inside)
  float g = clamp(log(1.0 + column * 8.0) / 3.0, 0.0, 1.0);
  vec3 sparkle = inside ? sf_starLayer(d, 300.0, 0.3, 1.0, pix, 77.0) * 0.55 + sf_starLayer(d, 700.0, 0.15, 1.0, pix, 91.0) * 0.15
                        : sf_starLayer(d, 520.0, 0.55, 1.0, pix, 77.0) * 0.5 + sf_starLayer(d, 1300.0, 0.6, 1.0, pix, 91.0) * 0.25;
  float Y = dot(L, vec3(0.2126, 0.7152, 0.0722));
  L *= Y * Y / (Y * Y + 0.012 * 0.012);
  return L * 0.06 + sparkle * g * (inside ? 0.3 : 0.3);
}

// ---- the Solar System
float tu_hit(vec3 c, float R, vec3 d) {               // nearest t, or −1 (precise for tiny far spheres)
  vec3 cr = cross(c, d);
  float h = R * R - dot(cr, cr);
  if (h < 0.0) return -1.0;
  float t = dot(c, d) - sqrt(h);
  return t > 0.0 ? t : -1.0;
}
float tu_ring(float rr) {                             // Saturn's rings, optical depth-ish by radius (planet radii)
  if (rr < 1.24 || rr > 2.27) return 0.0;
  float f = rr < 1.53 ? 0.18 : rr < 1.95 ? 0.95 : rr < 2.03 ? 0.06 : 0.62;
  if (abs(rr - 2.214) < 0.006) f *= 0.1;              // the Encke gap
  f *= 0.82 + 0.18 * sin(rr * 380.0) * sin(rr * 97.0);
  return f;
}
vec3 tu_surface(float kind, vec3 nl, float lat, float lon, vec3 alb) {
  vec3 q = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
  if (kind < 1.5) return alb * (0.75 + 0.45 * tu_n(q * 0.6));                                  // Mercury
  if (kind < 2.5) return alb * (0.92 + 0.12 * tu_n(vec3(lat * 0.6, lon * 0.05, 0.2)));          // Venus
  if (kind < 3.5) {                                                                             // Earth
    float spin = uTime * 0.045;
    q = vec3(cos(lat) * cos(lon + spin), sin(lat), cos(lat) * sin(lon + spin));
    vec3 qc = vec3(cos(lat) * cos(lon + spin * 1.25), sin(lat), cos(lat) * sin(lon + spin * 1.25));
    float land = smoothstep(0.52, 0.56, tu_n(q * 0.32 + 0.17) * 0.7 + tu_n(q * 0.9 + 0.4) * 0.3);
    vec3 ground = mix(vec3(0.1, 0.24, 0.08), vec3(0.55, 0.45, 0.3), smoothstep(0.4, 0.7, tu_n(q * 0.7 + 0.8)));
    vec3 c = mix(vec3(0.05, 0.16, 0.46), ground, land);
    c = mix(c, vec3(0.95), smoothstep(1.15, 1.25, abs(lat)));
    float cloud = smoothstep(0.5, 0.68, tu_n(qc * 0.55 + vec3(0.0, lat * 0.05, 0.6)) * 0.6 + tu_n(qc * 1.6 + 0.2) * 0.4);
    return mix(c, vec3(1.0), cloud * 0.9);
  }
  if (kind < 4.5) return alb * (0.7 + 0.5 * smoothstep(0.35, 0.65, tu_n(q * 0.4 + 0.9)));     // Moon
  if (kind < 5.5) return alb * (0.7 + 0.5 * tu_n(q * 0.5 + 0.3)) * vec3(1.0, 0.92, 0.88);       // Mars
  if (kind < 6.5) {                                                                             // Jupiter
    float w = sin(lat * 15.0 + 1.6 * tu_n(vec3(lat * 2.0, lon * 0.08, 0.5)));
    vec3 c = mix(vec3(0.62, 0.42, 0.28), vec3(0.95, 0.88, 0.74), smoothstep(-0.3, 0.4, w));
    float spot = exp(-pow((lat + 0.39) / 0.07, 2.0) - pow((lon - 1.0) / 0.16, 2.0));
    return mix(c, vec3(0.78, 0.36, 0.24), spot * 0.8);
  }
  if (kind < 7.5) {                                                                             // Saturn
    float w = sin(lat * 11.0 + 0.8 * tu_n(vec3(lat * 2.0, lon * 0.05, 0.9)));
    return alb * mix(vec3(0.86, 0.8, 0.66), vec3(1.0, 0.95, 0.8), smoothstep(-0.4, 0.5, w));
  }
  return alb * (0.94 + 0.08 * sin(lat * 9.0));                                                  // Uranus, Neptune
}
vec3 tu_solar(vec3 d, vec3 behind, float pix) {
  vec4 sun = texelFetch(s_sol, ivec2(0, 0), 0);
  vec3 col = behind;
  float tBest = 1e30;
  // planets: resolved discs, or bright dots while they are smaller than a pixel or two
  for (int i = 1; i <= 9; i++) {
    if (s_w.z <= 0.0) break;
    vec4 P = texelFetch(s_sol, ivec2(0, i), 0);    // centre from the camera (AU), radius (AU)
    vec4 Q = texelFetch(s_sol, ivec2(1, i), 0);    // axis, kind
    vec4 S = texelFetch(s_sol, ivec2(2, i), 0);    // albedo rgb, rings
    float dist = length(P.xyz);
    float angR = P.w / dist;
    vec3 toSunC = normalize(sun.xyz - P.xyz);
    float ang = acos(clamp(dot(d, P.xyz / dist), -1.0, 1.0));
    float dotW = 1.0 - smoothstep(0.8, 2.5, angR / pix);
    if (dotW > 0.0) {
      float sig = max(pix * 0.8, angR);
      float sunAU = length(sun.xyz - P.xyz);
      float I = s_gain.w * 6.0 * pow(angR / pix, 0.55) / sqrt(max(sunAU, 0.3));
      col += S.rgb * I * exp(-ang * ang / (2.0 * sig * sig)) * dotW * s_w.z;
    }
    float t = tu_hit(P.xyz, P.w, d);
    if (t > 0.0 && t < tBest && dotW < 1.0) {
      tBest = t;
      vec3 hp = d * t;
      vec3 nrm = normalize(hp - P.xyz);
      vec3 l = normalize(sun.xyz - hp);
      vec3 ax = Q.xyz;
      vec3 ex = normalize(cross(ax, abs(ax.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
      vec3 ey = cross(ax, ex);
      float lat = asin(clamp(dot(nrm, ax), -1.0, 1.0));
      float lon = atan(dot(nrm, ey), dot(nrm, ex));
      vec3 surf = tu_surface(Q.w, nrm, lat, lon, S.rgb);
      float lit = max(dot(nrm, l), 0.0);
      float shade = 1.0;
      if (S.a > 0.5) {                                 // the rings' shadow on Saturn
        float dl = dot(l, ax);
        if (abs(dl) > 1e-4) {
          float tr = -dot(hp - P.xyz, ax) / dl;
          if (tr > 0.0) shade *= 1.0 - 0.85 * tu_ring(length(hp + l * tr - P.xyz) / P.w);
        }
      }
      vec3 c = surf * (lit * shade * 1.0 + 0.006) * s_gain.w;
      if (Q.w > 2.5 && Q.w < 3.5) {                    // Earth's thin blue air at the limb
        float rim = pow(1.0 - max(dot(nrm, -d), 0.0), 3.0);
        c += vec3(0.25, 0.5, 1.0) * rim * smoothstep(-0.2, 0.4, dot(nrm, l)) * 0.9 * s_gain.w;
      }
      col = mix(col, c, (1.0 - dotW) * s_w.z);
    }
    if (S.a > 0.5 && dotW < 1.0) {                     // the rings themselves
      float dn = dot(d, Q.xyz);
      if (abs(dn) > 1e-6) {
        float tr = dot(P.xyz, Q.xyz) / dn;
        if (tr > 0.0) {
          vec3 rp = d * tr;
          float f = tu_ring(length(rp - P.xyz) / P.w);
          if (f > 0.0) {
            vec3 l = normalize(sun.xyz - rp);
            float shadow = tu_hit(P.xyz - rp, P.w, l) > 0.0 ? 0.08 : 1.0;   // Saturn's shadow on the rings
            vec3 rc = vec3(0.86, 0.78, 0.64) * (0.25 + 0.75 * abs(dot(l, Q.xyz))) * shadow * s_gain.w * 1.1;
            float a = f * (1.0 - dotW) * s_w.z;
            if (tr < tBest) col = mix(col, rc, a);
            else col += rc * a * 0.0;
          }
        }
      }
    }
  }
  // the Sun: a limb-darkened disc, and a glow that grows as we near it
  float sd = length(sun.xyz);
  float sAng = acos(clamp(dot(d, sun.xyz / sd), -1.0, 1.0));
  float sR = sun.w / sd;
  float ts = tu_hit(sun.xyz, sun.w, d);
  vec3 sunCol = tu_lum(5772.0);
  if (ts > 0.0 && ts < tBest) {
    float mu = sqrt(max(1.0 - pow(sAng / sR, 2.0), 0.0));
    col = sunCol * s_gain.z * 60.0 * (0.4 + 0.6 * mu);
  }
  float core = max(sR, pix * 0.75);
  float peak = 3.0 * pow(sR / pix / 1.8e-6, 0.26);
  float glow = peak * (exp(-sAng * sAng / (2.0 * core * core)) + 0.02 / (1.0 + pow(sAng / (5.0 * core), 2.5)));
  if (tBest > 1e29 || tBest > ts) col += sunCol * glow * s_gain.z * s_w.w;
  return col;
}

vec3 travelSky(vec3 ro, vec3 rd) {
  vec3 d = normalize(s_Rx * rd.x + s_Ry * rd.y + s_Rz * rd.z);     // ship frame → world
  float pix = sqrt(uPixOmega);
  vec3 col = vec3(0.0);
  for (int i = 0; i < ${GAL_K}; i++) col += tu_galaxy(d, i, s_w.x);
  col = (col + tu_icl(d) + tu_jet(d, pix)) * s_gain.x + tu_deep(d, pix) * s_deep;
  if (s_w.y > 0.0) {
    float trans;
    vec3 mw = tu_milkyWay(d, trans, pix);
    col = mix(col, col * trans + mw * s_gain.y, s_w.y);
  }
  if (s_w.z > 0.0 || s_w.w > 0.0) col = tu_solar(d, col, pix);
  return col;
}`;

const POINTS = /* glsl */ `
uniform vec3 s_Rx;
uniform vec3 s_Ry;
uniform vec3 s_Rz;
uniform vec3 s_camK;        // camera, kly (the Sun at the origin)
uniform vec3 s_tile;        // camera position mod the star tile, ly
uniform vec4 s_pts;         // x: galaxy cut (rad), y: galaxy gain, z: star gain, w: Milky Way point gain
bool travelPoint(out vec3 dirShip, out vec3 energy) {
  const float TILE = ${TILE.toFixed(1)};
  vec3 rel;
  vec3 colr = bb(aT) / max(dot(bb(aT), vec3(0.2126, 0.7152, 0.0722)), 1e-6);
  if (aKind > 0.5 && aKind < 1.5) {
    if (s_pts.z <= 0.0) return false;
    rel = mod(aPos * TILE - s_tile + 0.5 * TILE, TILE) - 0.5 * TILE;      // the nearest copy of the tile
    float d = length(rel);
    if (d < 0.05) return false;
    float fade = 1.0 - smoothstep(0.38 * TILE, 0.5 * TILE, d);
    energy = s_pts.z * aLum * fade / max(d * d, 0.8) * colr;
  } else {
    rel = aPos - s_camK;
    float d = length(rel);
    float ang = aSize / max(d, 1e-6);
    float g;
    if (aKind > 1.5) g = s_pts.w * (1.0 - smoothstep(0.0012, 0.003, ang));   // the Milky Way from afar
    else g = s_pts.y * (1.0 - smoothstep(0.45 * s_pts.x, 0.75 * s_pts.x, ang));   // handed to the sky when big
    if (g <= 0.0) return false;
    float e = g * pow(aLum / (d * d), 0.8);
    energy = e / (1.0 + e / 1.6) * colr;                      // soft-capped: a near galaxy is a smudge, not a star
  }
  vec3 n = normalize(rel);
  dirShip = vec3(dot(n, s_Rx), dot(n, s_Ry), dot(n, s_Rz));                  // world → ship frame
  return true;
}`;

// ------------------------------------------------------------------------------------------------- per frame
function galaxyTable(cam) {
  const gs = galaxies();
  const scored = [];
  for (let i = 0; i < gs.length; i += 1) {
    const d = len(sub(gs[i].p, cam));
    scored.push([gs[i].R / d, i, d]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  const kth = scored[Math.min(GAL_K, scored.length) - 1][0];
  const cut = Math.max(kth / 0.45, 0.004);
  const data = new Float32Array(GAL_K * 4 * 4);
  for (let row = 0; row < GAL_K && row < scored.length; row += 1) {
    const [ang, i] = scored[row];
    if (ang < 0.45 * cut) break;
    const g = gs[i];
    const rel = mul(sub(g.p, cam), 1e-3);
    data.set([rel[0], rel[1], rel[2], g.R / 1e3, g.n[0], g.n[1], g.n[2], g.type, g.T, g.bright, g.seed, g.shape, 0, 0, 0, 0], row * 16);
  }
  return { data, cut };
}
function solarTable(cam) {
  const camAU = mul(cam, 1 / AU);
  const data = new Float32Array(12 * 4 * 4);
  const rel = p => sub(p, camAU);
  const s = rel(SUN);
  data.set([s[0], s[1], s[2], SUN_R], 0);
  BODIES.forEach((b, k) => {
    const r = rel(b.pos);
    data.set([r[0], r[1], r[2], b.R, b.axis[0], b.axis[1], b.axis[2], b.kind, b.alb[0], b.alb[1], b.alb[2], b.kind === 7 ? 1 : 0, 0, 0, 0, 0], (k + 1) * 16);
  });
  return data;
}

let frameKey = 0;
export const todayUniverse = {
  id: "today-universe",
  number: "T1",
  title: "Today's universe",
  titleZh: "今日宇宙",
  defaults: { phi: 0, tbg: 0 },
  skyScale: 0.5,          // the museum draws it at half resolution (unmeasured on iPad); the film uses full()
  textures: [{ name: "s_noise", generate: noiseVolume }],
  sky: SKY,
  points: {
    count: 0,
    stride: 7,
    attributes: [["aPos", 3, 0], ["aT", 1, 3], ["aLum", 1, 4], ["aKind", 1, 5], ["aSize", 1, 6]],
    data: null,
    glsl: POINTS,
  },
  pointData() {
    const data = pointData();
    this.points.count = data.length / 7;
    return data;
  },
  rideAt,
  frame(state) {
    const tau = state.tour ?? (state.progress ?? 0) * TOUR_SECONDS;
    const ride = rideAt(tau);
    const cam = ride.p;
    // C = the wanted view basis (world); K = the camera's basis in the ship frame (host camera(yaw, pitch)); ship = C·Kᵀ
    const yaw = state.aim?.yaw ?? 0, pitch = state.aim?.pitch ?? 0;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const K = [[cy, 0, -sy], [sy * sp, cp, cy * sp], [sy * cp, -sp, cy * cp]];   // right, up, back
    const [ox, oy] = state.aimOffset ?? [0, 0];
    const look = norm(sub(sub(ride.look, mul(ride.right, Math.tan(ox))), mul(ride.up, Math.tan(oy))));
    const right = norm(cross(look, ride.up)), upv = cross(right, look);
    const C = [right, upv, mul(look, -1)];
    const axis = i => add(add(mul(C[0], K[0][i]), mul(C[1], K[1][i])), mul(C[2], K[2][i]));
    const shipX = axis(0), shipY = axis(1), back = axis(2);
    const dSun = len(cam);
    const gal = galaxyTable(cam);
    const mwRel = mul(sub(cam, MW_CENTRE), 1e-3);
    const mwAng = MW_RADIUS / len(sub(cam, MW_CENTRE));
    const tile = cam.map(x => ((x % TILE) + TILE) % TILE);
    const starW = 1 - ease((dSun - 900) / 3500);
    const solarW = 1 - ease((dSun - 0.6) / 1.4);
    const sunW = 1 - ease((dSun - 1500) / 3000);          // the Sun as a star until it is lost among the others
    const toM87 = sub(M87, cam), dM87 = len(toM87);
    const m87k = mul(toM87, 1e-3);
    const height = Math.abs(cam[1] - MW_CENTRE[1]) / 1e3;
    const mwGain = 2.6 + 3.9 * ease(Math.log(Math.max(height, 1e-3) / 2) / Math.log(30 / 2));
    frameKey += 1;
    return {
      exposure: state.exposure ?? 1.0,
      uniforms: {
        s_Rx: ["3f", shipX], s_Ry: ["3f", shipY], s_Rz: ["3f", back],
        s_mw: ["3f", mwRel],
        s_w: ["4f", [gal.cut, ease((mwAng - 0.0012) / 0.0018), solarW, sunW]],
        s_gain: ["4f", state.gains ?? [1.0, mwGain, 1.0, 2.2]],
        s_camK: ["3f", mul(cam, 1e-3)],
        s_tile: ["3f", tile],
        s_icl: ["4f", [m87k[0], m87k[1], m87k[2], 420]],
        s_iclA: ["1f", (state.icl ?? 0.012) * (1 - ease((dM87 - 5e6) / 9e6))],
        s_jetA: ["4f", [m87k[0], m87k[1], m87k[2], (state.jet ?? 2.5) * (1 - ease((dM87 - 1.2e6) / 2.5e6))]],
        s_jetB: ["4f", [m87k[0] + JET[0] * JET_LENGTH / 1e3, m87k[1] + JET[1] * JET_LENGTH / 1e3, m87k[2] + JET[2] * JET_LENGTH / 1e3, 0.35]],
        s_deep: ["1f", state.deep ?? 1.0],
        s_pts: ["4f", [gal.cut, state.pointGain ?? 9000, (state.starGain ?? 5) * starW, state.mwPointGain ?? 9000]],
      },
      tables: {
        s_gal: { key: `g${frameKey}`, width: 4, height: GAL_K, data: gal.data },
        s_sol: { key: `s${frameKey}`, width: 4, height: 12, data: solarTable(cam) },
      },
      readout: { stage: ride.stage, tour: Math.round(tau * 100) / 100, sunDistanceLy: dSun, galaxyCut: gal.cut },
    };
  },
};
