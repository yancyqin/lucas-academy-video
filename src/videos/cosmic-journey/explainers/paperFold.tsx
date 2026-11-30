// Explainer "paperFold" (CJ601): "… Is there a shortcut? Imagine an ant on a sheet of paper, with home on the far
// side. Fold the paper, and the two points touch. Poke a hole, and the ant steps straight through. That's the idea of
// a wormhole: a tunnel connecting two faraway places."
//
// A computed 3-D sheet (an inextensible strip: flat, one constant-curvature bend, flat), projected through a
// perspective camera and drawn back to front. Beats: the sheet in 3/4 view with Earth far away and a long dotted path
// (a speck of light crawls along it and gets nowhere); a tiny ant appears and trudges; the far half folds down and
// under until home sits right below the ant, back to back; a pencil pokes through both layers; the ant walks into the
// hole, round the inside of the little tunnel and out underneath, to home (the camera dips to look at the other side);
// the tunnel glows into a ring, a hint of the film's wormhole "crystal ball". No words.
//
// Pure function of (t, dur): every beat is a fraction of dur.
import type { FC, ReactElement } from "react";
import { C, Photon, Space, Stage, W, clamp01, ease, lerp, rise, type ExplainerProps } from "../kit";

// ---- Beats, as fractions of dur --------------------------------------------------------------------------------
const B = {
  sheetIn: [0.0, 0.07] as const,
  homeIn: [0.05, 0.12] as const,
  pathDraw: [0.1, 0.26] as const,
  crawl: [0.13, 0.33] as const, // a speck of light crawls along the path: far too slow
  antIn: [0.32, 0.37] as const,
  trudge: [0.37, 0.52] as const,
  fold: [0.53, 0.67] as const, // the far half folds down and under
  pencilDown: [0.69, 0.745] as const,
  pencilUp: [0.75, 0.79] as const,
  antGo: [0.785, 0.885] as const, // to the hole, through, out underneath, home
  arrive: [0.885, 0.92] as const,
  ring: [0.9, 0.99] as const,
};

// ---- Sheet geometry (world units; X along the sheet, Y across it, Z up) ----------------------------------------
type V3 = [number, number, number];
const L = 1600;
const WD = 640;
const RHO0 = 300; // curl radius when the fold starts
const RHO_END = 22; // ... when it is done: the two layers end 2·22 = 44 apart
const S_ANT0 = 60; // where the ant appears
const S_ANT1 = 96; // where it has trudged to when the fold begins
const XH = 152; // the hole (both layers, after the fold)
const RH = 22; // hole radius
const S_HOME = 1350; // home on the sheet; after the fold it sits at X = L − S_HOME = 250, under the top layer
const XHOME = L - S_HOME;
const RE = 22; // Earth radius
const ANT_LEN = 40;

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => mul(a, 1 / Math.max(1e-9, Math.hypot(a[0], a[1], a[2])));

type Fold = { th: number; rho: number };
function foldAt(u: number): Fold {
  const k = rise(u, B.fold[0], B.fold[1]);
  return { th: Math.PI * k, rho: RHO_END + (RHO0 - RHO_END) * (1 - k) * (1 - k) };
}
/** A point of the sheet (s along it, v across it) and the normal of its printed face. The bend curls downward. */
function sheet(s: number, v: number, f: Fold): { p: V3; n: V3 } {
  const { th, rho } = f;
  const u0 = L / 2 - (rho * th) / 2;
  const u1 = L / 2 + (rho * th) / 2;
  if (s <= u0 || th < 1e-6) return { p: [s, v, 0], n: [0, 0, 1] };
  if (s < u1) {
    const ph = (s - u0) / rho;
    return { p: [u0 + rho * Math.sin(ph), v, -rho * (1 - Math.cos(ph))], n: [Math.sin(ph), 0, Math.cos(ph)] };
  }
  const x1 = u0 + rho * Math.sin(th);
  const z1 = -rho * (1 - Math.cos(th));
  const d = s - u1;
  return { p: [x1 + d * Math.cos(th), v, z1 - d * Math.sin(th)], n: [Math.sin(th), 0, Math.cos(th)] };
}

// ---- Camera ----------------------------------------------------------------------------------------------------
type Key = { u: number; t: V3; d: number; el: number; yaw: number };
const KEYS: Key[] = [
  { u: 0.0, t: [800, 0, 0], d: 2050, el: 31, yaw: 13 },
  { u: 0.52, t: [790, 0, 0], d: 1960, el: 30, yaw: 12 },
  { u: 0.6, t: [700, 0, -390], d: 2550, el: 26, yaw: 16 }, // keeps the swinging half above the subtitle band
  { u: 0.69, t: [420, 0, -40], d: 1450, el: 30, yaw: 18 },
  { u: 0.745, t: [185, 0, -10], d: 780, el: 28, yaw: 22 },
  { u: 0.8, t: [185, 0, -20], d: 620, el: 25, yaw: 24 },
  { u: 0.87, t: [200, 0, -34], d: 640, el: -22, yaw: 24 },
  { u: 0.93, t: [170, 0, -22], d: 540, el: -26, yaw: 20 },
  { u: 1.0, t: [160, 0, -22], d: 480, el: -28, yaw: 18 },
];
const FOCAL = 1900;
const CX = W / 2;
const CY = 465;
type Cam = { pos: V3; f: V3; r: V3; up: V3 };
function camAt(u: number): Cam {
  let i = 0;
  while (i < KEYS.length - 2 && u > KEYS[i + 1].u) i += 1;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const k = ease((u - a.u) / (b.u - a.u));
  const t: V3 = [lerp(a.t[0], b.t[0], k), lerp(a.t[1], b.t[1], k), lerp(a.t[2], b.t[2], k)];
  const d = Math.exp(lerp(Math.log(a.d), Math.log(b.d), k));
  const el = (lerp(a.el, b.el, k) * Math.PI) / 180;
  const yaw = (lerp(a.yaw, b.yaw, k) * Math.PI) / 180;
  const f: V3 = [Math.sin(yaw) * Math.cos(el), Math.cos(yaw) * Math.cos(el), -Math.sin(el)];
  const r: V3 = [Math.cos(yaw), -Math.sin(yaw), 0];
  return { pos: sub(t, mul(f, d)), f, r, up: cross(r, f) };
}
/** Screen x, y and depth. */
function proj(c: Cam, p: V3): [number, number, number] {
  const d = sub(p, c.pos);
  const z = Math.max(1, dot(d, c.f));
  return [CX + (FOCAL * dot(d, c.r)) / z, CY - (FOCAL * dot(d, c.up)) / z, z];
}
const pts = (xs: [number, number, number][]) => xs.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" ");

// ---- The ant (drawn flat in the local frame of the surface it walks on) ----------------------------------------
type Frame = { p: V3; T: V3; N: V3 };
function antShapes(c: Cam, fr: Frame, gait: number, key: string): ReactElement[] {
  const S = cross(fr.N, fr.T); // the ant's left
  const at = (a: number, b: number, h = 1.2): V3 => add(add(add(fr.p, mul(fr.T, a)), mul(S, b)), mul(fr.N, h));
  const ell = (ca: number, ra: number, rb: number, h: number) =>
    Array.from({ length: 18 }, (_, i) => {
      const w = (i / 18) * Math.PI * 2;
      return proj(c, at(ca + ra * Math.cos(w), rb * Math.sin(w), h));
    });
  const s = ANT_LEN / 40;
  const out: ReactElement[] = [];
  // legs: three per side, alternating tripods
  [-3, 3, 9].forEach((la, i) => {
    [1, -1].forEach((side) => {
      const ph = Math.sin(gait + (i % 2 === 0 ? 0 : Math.PI) + (side > 0 ? 0 : Math.PI));
      const knee = at((la + 2 * ph) * s, side * 10 * s, 2);
      const foot = at((la + (i - 1) * 7 + 4 * ph) * s, side * 18 * s, 0.4);
      const hip = at(la * s * 0.4 + 2 * s, side * 3 * s, 2);
      out.push(<polyline key={`${key}l${i}${side}`} points={pts([proj(c, hip), proj(c, knee), proj(c, foot)])} fill="none" stroke={C.ship} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />);
    });
  });
  // antennae
  [1, -1].forEach((side) => {
    out.push(<polyline key={`${key}a${side}`} points={pts([proj(c, at(16 * s, side * 2 * s, 2)), proj(c, at(22 * s, side * 6 * s, 3)), proj(c, at(27 * s, side * 10 * s, 2))])} fill="none" stroke={C.ship} strokeWidth={1.8} strokeLinecap="round" />);
  });
  out.push(<polygon key={`${key}b`} points={pts(ell(-10 * s, 10 * s, 7.5 * s, 3))} fill={C.ship} />);
  out.push(<polygon key={`${key}t`} points={pts(ell(3 * s, 5.5 * s, 4 * s, 3))} fill={C.ship} />);
  out.push(<polygon key={`${key}h`} points={pts(ell(13 * s, 5.5 * s, 5 * s, 3))} fill="#d6f0ff" />);
  return out;
}

/** Where the ant is, which way it faces, and which side of the paper it is on, at u. */
function antAt(u: number, f: Fold): { fr: Frame; walking: boolean; side: "top" | "tube" | "under" } {
  if (u < B.trudge[1]) {
    const s = lerp(S_ANT0, S_ANT1, rise(u, B.trudge[0], B.trudge[1]));
    return { fr: { p: sheet(s, 0, f).p, T: [1, 0, 0], N: [0, 0, 1] }, walking: u > B.trudge[0] && u < B.trudge[1], side: "top" };
  }
  const gap = 2 * f.rho;
  const k = clamp01((u - B.antGo[0]) / (B.antGo[1] - B.antGo[0]));
  // legs of the walk, by arc length: top (S_ANT1 → rim), over the lip, spiral down the tube, round the lower lip, out
  const xRimL = XH - RH;
  const xRimR = XH + RH;
  const xEnd = XHOME - RE - ANT_LEN / 2 - 6;
  const lTop = xRimL - S_ANT1;
  const lLip = 14;
  const lTube = Math.hypot(Math.PI * RH, gap) * 1.1;
  const lOut = xEnd - xRimR;
  const tot = lTop + lLip + lTube + lLip + lOut;
  let d = ease(k) * tot;
  if (d < lTop) return { fr: { p: [S_ANT1 + d, 0, 0], T: [1, 0, 0], N: [0, 0, 1] }, walking: k > 0 && k < 1, side: "top" };
  d -= lTop;
  if (d < lLip) {
    const b = ((d / lLip) * Math.PI) / 2;
    return { fr: { p: [xRimL, 0, 0], T: [Math.cos(b), 0, -Math.sin(b)], N: [Math.sin(b), 0, Math.cos(b)] }, walking: true, side: d / lLip < 0.5 ? "top" : "tube" };
  }
  d -= lLip;
  if (d < lTube) {
    const q = d / lTube;
    const a = Math.PI + Math.PI * ease(q); // −X side → front (−Y) → +X side
    const z = -gap * q;
    const a2 = Math.PI + Math.PI * ease(Math.min(1, q + 0.01));
    const z2 = -gap * Math.min(1, q + 0.01);
    const p: V3 = [XH + RH * Math.cos(a), RH * Math.sin(a), z];
    const p2: V3 = [XH + RH * Math.cos(a2), RH * Math.sin(a2), z2];
    const T = q > 0.99 ? ([0, 0, -1] as V3) : norm(sub(p2, p));
    return { fr: { p, T, N: [-Math.cos(a), -Math.sin(a), 0] }, walking: true, side: "tube" };
  }
  d -= lTube;
  if (d < lLip) {
    const b = ((d / lLip) * Math.PI) / 2;
    return { fr: { p: [xRimR, 0, -gap], T: [Math.sin(b), 0, -Math.cos(b)], N: [-Math.cos(b), 0, -Math.sin(b)] }, walking: true, side: d / lLip < 0.5 ? "tube" : "under" };
  }
  d -= lLip;
  return { fr: { p: [xRimR + Math.min(d, lOut), 0, -gap], T: [1, 0, 0], N: [0, 0, -1] }, walking: k < 1, side: "under" };
}

// ---- Earth (a small glowing sphere sitting on the paper) --------------------------------------------------------
function earth(c: Cam, centre: V3, o: number, glow: number): ReactElement {
  const [x, y, z] = proj(c, centre);
  const r = (FOCAL * RE) / z;
  return (
    <g key="earth" opacity={o}>
      <circle cx={x} cy={y} r={r * (2.6 + glow * 1.6)} fill="url(#pf-homeGlow)" opacity={0.75 + 0.25 * glow} />
      <circle cx={x} cy={y} r={r} fill="url(#pf-earth)" />
      <path
        d={`M${x - r * 0.55},${y - r * 0.25} q${r * 0.25},${-r * 0.45} ${r * 0.6},${-r * 0.2} q${r * 0.1},${r * 0.3} ${-r * 0.15},${r * 0.45} q${-r * 0.3},${r * 0.05} ${-r * 0.45},${-r * 0.25} Z M${x + r * 0.1},${y + r * 0.3} q${r * 0.35},${-r * 0.1} ${r * 0.5},${r * 0.15} q${-r * 0.1},${r * 0.3} ${-r * 0.4},${r * 0.25} Z`}
        fill={C.green}
        opacity={0.85}
      />
      <circle cx={x} cy={y} r={r} fill="none" stroke="#dff2ff" strokeWidth={1.2} opacity={0.7} />
    </g>
  );
}

// ---- The pencil (a vertical cylinder with a sharpened cone), clipped to a height band ---------------------------
const P_CONE = 3.4 * RH; // cone height (radius RH at its top)
const P_LEN = 760;
function pencil(c: Cam, tipZ: number, zLo: number, zHi: number, key: string): ReactElement | null {
  const lo = Math.max(zLo, tipZ);
  const hi = Math.min(zHi, tipZ + P_LEN);
  if (hi <= lo) return null;
  const radiusAt = (z: number) => Math.min(RH, ((z - tipZ) / P_CONE) * RH);
  const band = (z0: number, z1: number, fill: string, stroke: string, k: string) => {
    if (z1 <= z0) return null;
    const a = proj(c, [XH, 0, z0]);
    const b = proj(c, [XH, 0, z1]);
    const ax = b[0] - a[0];
    const ay = b[1] - a[1];
    const al = Math.max(1e-6, Math.hypot(ax, ay));
    const nx = -ay / al;
    const ny = ax / al;
    const wa = (FOCAL * radiusAt(z0)) / a[2];
    const wb = (FOCAL * radiusAt(z1)) / b[2];
    const poly: [number, number, number][] = [
      [a[0] + nx * wa, a[1] + ny * wa, 0],
      [b[0] + nx * wb, b[1] + ny * wb, 0],
      [b[0] - nx * wb, b[1] - ny * wb, 0],
      [a[0] - nx * wa, a[1] - ny * wa, 0],
    ];
    return <polygon key={k} points={pts(poly)} fill={fill} stroke={stroke} strokeWidth={1.4} strokeLinejoin="round" />;
  };
  const zLead = tipZ + P_CONE * 0.32;
  const zCone = tipZ + P_CONE;
  return (
    <g key={key}>
      {band(lo, Math.min(hi, zLead), "#3b4252", "#9aa6bf", "g")}
      {band(Math.max(lo, zLead), Math.min(hi, zCone), "#d9c3a0", "#f3e6cf", "w")}
      {band(Math.max(lo, zCone), hi, "#5f6f9c", "#c9d6f0", "b")}
      {hi > zCone + 40 ? band(Math.max(lo, zCone + 30), Math.min(hi, zCone + 44), "#aebbd9", "none", "s") : null}
    </g>
  );
}

// ---- Convex hull (for the tunnel's silhouette) -------------------------------------------------------------------
function hull(p: [number, number][]): [number, number][] {
  const a = [...p].sort((m, n) => m[0] - n[0] || m[1] - n[1]);
  const cr = (o: [number, number], m: [number, number], n: [number, number]) => (m[0] - o[0]) * (n[1] - o[1]) - (m[1] - o[1]) * (n[0] - o[0]);
  const lo: [number, number][] = [];
  for (const q of a) {
    while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  const up: [number, number][] = [];
  for (let i = a.length - 1; i >= 0; i -= 1) {
    const q = a[i];
    while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

// ---- The explainer ---------------------------------------------------------------------------------------------
export const PaperFold: FC<ExplainerProps> = ({ t, dur }) => {
  const u = t / dur;
  const f = foldAt(u);
  const c = camAt(u);
  const gap = 2 * f.rho;
  const ringK = rise(u, B.ring[0], B.ring[1]);
  const sheetO = rise(u, B.sheetIn[0], B.sheetIn[1]) * (1 - 0.55 * ringK);

  // pencil: down through both layers, then back up and away
  const zTop = 520;
  const zDeep = -gap - P_CONE * 1.25;
  const pencilZ =
    u < B.pencilDown[0] ? zTop * 3 : u < B.pencilUp[0] ? lerp(zTop, zDeep, ease((u - B.pencilDown[0]) / (B.pencilDown[1] - B.pencilDown[0]))) : lerp(zDeep, zTop * 1.6, ease((u - B.pencilUp[0]) / (B.pencilUp[1] - B.pencilUp[0])));
  const pencilO = Math.min(rise(u, B.pencilDown[0], B.pencilDown[0] + 0.012), 1 - rise(u, B.pencilUp[1] - 0.015, B.pencilUp[1]));
  const coneR = (z: number) => clamp01((z - pencilZ) / P_CONE) * RH;
  // a hole opens where the tip has passed, and stays
  const poked = u >= B.pencilDown[0];
  const holeTop = poked ? (u >= B.pencilUp[0] ? RH : coneR(0)) : 0;
  const holeLow = poked ? (u >= B.pencilUp[0] ? RH : coneR(-gap)) : 0;
  const tunnelO = rise(u, B.pencilUp[0], B.pencilUp[1]) * 0.9 + ringK * 0.1;

  // ---- the sheet: strips, grid and path, split into the near half (ant) and the far half (home) ----
  const u0 = L / 2 - (f.rho * f.th) / 2;
  const u1 = L / 2 + (f.rho * f.th) / 2;
  const samples: number[] = [];
  for (let s = 0; s <= L + 1e-6; s += 20) samples.push(s);
  if (f.th > 1e-4) for (let i = 1; i < 24; i += 1) samples.push(u0 + ((u1 - u0) * i) / 24);
  samples.sort((a, b) => a - b);
  const halfOf = (s0: number, s1: number) => ((s0 + s1) / 2 < L / 2 ? 0 : 1);
  const strips: ReactElement[][] = [[], []];
  for (let i = 0; i + 1 < samples.length; i += 1) {
    const s0 = samples[i];
    const s1 = samples[i + 1];
    if (s1 - s0 < 1e-3) continue;
    const q = [sheet(s0, -WD / 2, f).p, sheet(s1, -WD / 2, f).p, sheet(s1, WD / 2, f).p, sheet(s0, WD / 2, f).p].map((p) => proj(c, p));
    strips[halfOf(s0, s1)].push(<polygon key={`s${i}`} points={pts(q)} fill="rgba(165, 195, 255, 0.12)" stroke="rgba(165, 195, 255, 0.12)" strokeWidth={0.6} />);
  }
  const grid: ReactElement[][] = [[], []];
  for (let s = 0; s <= L + 1e-6; s += 80) {
    const edge = s === 0 || Math.abs(s - L) < 1e-6;
    const a = proj(c, sheet(s, -WD / 2, f).p);
    const b = proj(c, sheet(s, WD / 2, f).p);
    grid[s < L / 2 ? 0 : 1].push(<line key={`g${s}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#c6d8ff" strokeWidth={edge ? 2 : 1} opacity={edge ? 0.75 : 0.22} />);
  }
  for (let v = -WD / 2; v <= WD / 2 + 1e-6; v += 80) {
    const edge = Math.abs(Math.abs(v) - WD / 2) < 1e-6;
    for (const h of [0, 1]) {
      const ss = samples.filter((s) => (h === 0 ? s <= L / 2 : s >= L / 2));
      grid[h].push(<polyline key={`v${v}${h}`} points={pts(ss.map((s) => proj(c, sheet(s, v, f).p)))} fill="none" stroke="#c6d8ff" strokeWidth={edge ? 2 : 1} opacity={edge ? 0.75 : 0.22} />);
    }
  }
  // the long dotted path from the ant's start to home (it bends with the sheet)
  const pathK = rise(u, B.pathDraw[0], B.pathDraw[1]);
  const pathO = 1 - 0.7 * rise(u, B.antGo[0], B.antGo[0] + 0.05) - 0.3 * ringK;
  const dots: ReactElement[][] = [[], []];
  for (let s = S_ANT0; s <= S_HOME - RE - 6; s += 26) {
    const k = (s - S_ANT0) / (S_HOME - S_ANT0);
    if (k > pathK) break;
    const hx = s < L / 2 ? s : L - s; // after the fold, both halves line up in X
    const hr = s < L / 2 ? holeTop : holeLow; // each layer loses its dots only once its own hole is open
    if (hr > 0.5 && f.th > 3 && Math.abs(hx - XH) < hr + 4) continue;
    const { p, n } = sheet(s, 0, f);
    const [x, y, z] = proj(c, add(p, mul(n, 0.8)));
    dots[s < L / 2 ? 0 : 1].push(<circle key={`d${s}`} cx={x} cy={y} r={(FOCAL * 3.6) / z} fill={C.ink} opacity={0.7 * pathO} />);
  }

  // hole masks (each layer only loses its own hole)
  const holePoly = (at: (a: number) => [number, number]) =>
    pts(Array.from({ length: 36 }, (_, i) => {
      const [ss, v] = at((i / 36) * Math.PI * 2);
      return proj(c, sheet(ss, v, f).p);
    }));
  const topHole = holeTop > 0.5 ? holePoly((a) => [XH + holeTop * Math.cos(a), holeTop * Math.sin(a)]) : "";
  const lowHole = holeLow > 0.5 ? holePoly((a) => [L - XH - holeLow * Math.cos(a), holeLow * Math.sin(a)]) : "";

  // the tunnel between the layers (a short collar joining the two holes)
  const ring = (z: number, r: number) => Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2;
    return proj(c, [XH + r * Math.cos(a), r * Math.sin(a), z]);
  });
  const tunnel: ReactElement[] = [];
  if (tunnelO > 0.001 && f.th > 3) {
    const rings = [0, 0.25, 0.5, 0.75, 1].map((q) => ring(-gap * q, RH * (1 - 0.12 * Math.sin(Math.PI * q))));
    const h = hull(rings.flat().map((q) => [q[0], q[1]] as [number, number]));
    tunnel.push(<polygon key="tf" points={h.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" ")} fill="url(#pf-tunnel)" opacity={tunnelO * 0.55} />);
    rings.forEach((rg, i) => {
      tunnel.push(<polygon key={`tr${i}`} points={pts(rg)} fill="none" stroke={C.light} strokeWidth={i === 0 || i === 4 ? 2.4 : 1.1} opacity={tunnelO * (i === 0 || i === 4 ? 0.95 : 0.4)} />);
    });
  }
  const rim = (which: "top" | "low") => {
    const r = which === "top" ? holeTop : holeLow;
    if (r < 0.5) return null;
    return <polygon key={`rim${which}`} points={pts(ring(which === "top" ? 0 : -gap, r))} fill="none" stroke={C.lightHot} strokeWidth={2.6} opacity={0.95} filter="url(#pf-soft)" />;
  };

  // ---- Earth, the ant, the crawling light ----
  const homeK = rise(u, B.homeIn[0], B.homeIn[1]);
  const arriveK = rise(u, B.arrive[0], B.arrive[1]);
  const home = sheet(S_HOME, 0, f);
  const homeCentre = add(home.p, mul(home.n, RE));
  const ant = antAt(u, f);
  const antO = rise(u, B.antIn[0], B.antIn[1]);
  const gait = ant.walking ? t * 22 : 0;
  const antEls = antO > 0.001 ? <g key="ant" opacity={antO} filter="url(#pf-soft)">{antShapes(c, ant.fr, gait, "ant")}</g> : null;
  const crawlK = rise(u, B.crawl[0], B.crawl[1]);
  const crawlO = Math.min(rise(u, B.crawl[0], B.crawl[0] + 0.03), 1 - rise(u, B.crawl[1] - 0.04, B.crawl[1] + 0.02));
  let crawl: ReactElement | null = null;
  if (crawlO > 0.001) {
    const s = lerp(S_ANT0, S_ANT0 + 0.3 * (S_HOME - S_ANT0), crawlK);
    const [x, y, z] = proj(c, add(sheet(s, 0, f).p, [0, 0, 4]));
    crawl = <Photon key="crawl" x={x} y={y} r={(FOCAL * 6) / z} opacity={crawlO} />;
  }

  // ---- back-to-front order ----
  // Camera above the paper: the far half (folding under) first, then the near half. Below the paper: the reverse.
  const camAbove = c.pos[2] > -f.rho;
  const farFacing = dot(home.n, sub(c.pos, home.p)) > 0; // is home's printed face turned towards the camera?
  const halfGroup = (h: 0 | 1) => (
    <g key={`half${h}`} opacity={sheetO} mask={`url(#pf-hole${h})`}>
      {strips[h]}
      {grid[h]}
      {h === 0 || farFacing ? dots[h] : null}
    </g>
  );
  // seen through the paper (its face turned away from the camera), home is veiled, so it reads as "on the other side"
  const homeFacing = dot(home.n, norm(sub(c.pos, home.p)));
  const homeVeil = 0.5 + 0.5 * ease((homeFacing + 0.2) / 0.4);
  const homeEl = earth(c, homeCentre, homeK * homeVeil, arriveK * (1 - 0.4 * ringK));
  const dotsFarBack = !farFacing ? <g key="dotsback" opacity={sheetO}>{dots[1]}</g> : null;
  const pAbove = pencilO > 0 ? pencil(c, pencilZ, 0, 1e5, "pa") : null;
  // the paper veils what is behind it: the part of the pencil past one layer is dimmed, past two more so
  const veil = (el: ReactElement | null, k: number, key: string) => (el ? <g key={key} opacity={k}>{el}</g> : null);
  const pMid = pencilO > 0 ? veil(pencil(c, pencilZ, -gap, 0, "pm"), camAbove ? 0.62 : 1, "vm") : null;
  const pBelow = pencilO > 0 ? veil(pencil(c, pencilZ, -1e5, -gap, "pb"), camAbove ? 0.4 : 1, "vb") : null;
  const antTop = ant.side === "top" ? antEls : null;
  const antTube = ant.side === "tube" ? antEls : null;
  const antUnder = ant.side === "under" ? antEls : null;

  let layers: (ReactElement | null)[];
  if (camAbove) {
    layers = [
      pBelow,
      antUnder,
      farFacing ? null : homeEl,
      dotsFarBack,
      halfGroup(1),
      farFacing ? homeEl : null,
      rim("low"),
      <g key="tun">{tunnel}</g>,
      antTube,
      pMid,
      halfGroup(0),
      crawl,
      rim("top"),
      antTop,
      pAbove,
    ];
  } else {
    layers = [pAbove, antTop, halfGroup(0), rim("top"), crawl, pMid, <g key="tun">{tunnel}</g>, antTube, rim("low"), dotsFarBack, halfGroup(1), homeEl, antUnder, pBelow];
  }

  // ---- the last beat: the tunnel's mouth glows into a ring, a small crystal ball ----
  let ball: ReactElement | null = null;
  if (ringK > 0.001) {
    const m = proj(c, [XH, 0, -gap / 2]);
    const rr = (FOCAL * RH * 1.25) / m[2];
    ball = (
      <g key="ball" opacity={ringK}>
        <circle cx={m[0]} cy={m[1]} r={rr * 2.4} fill="url(#pf-ballGlow)" />
        <circle cx={m[0]} cy={m[1]} r={rr} fill="url(#pf-ball)" />
        <circle cx={m[0]} cy={m[1]} r={rr} fill="none" stroke={C.light} strokeWidth={3} filter="url(#glow)" />
        {[
          [-0.35, -0.2, 1.4],
          [0.25, 0.3, 1.1],
          [0.1, -0.45, 1],
          [-0.15, 0.4, 0.9],
          [0.45, -0.05, 1.2],
        ].map(([dx, dy, s], i) => (
          <circle key={i} cx={m[0] + dx * rr} cy={m[1] + dy * rr} r={s * 1.6} fill="#ffffff" opacity={0.85} />
        ))}
        <ellipse cx={m[0] + 0.05 * rr} cy={m[1] + 0.02 * rr} rx={rr * 0.42} ry={rr * 0.12} transform={`rotate(-20 ${m[0]} ${m[1]})`} fill="url(#pf-galaxy)" />
      </g>
    );
  }

  return (
    <Space t={t}>
      <Stage>
        <defs>
          <mask id="pf-hole0" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={1080}>
            <rect x={0} y={0} width={W} height={1080} fill="#fff" />
            {topHole ? <polygon points={topHole} fill="#000" /> : null}
          </mask>
          <mask id="pf-hole1" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={1080}>
            <rect x={0} y={0} width={W} height={1080} fill="#fff" />
            {lowHole ? <polygon points={lowHole} fill="#000" /> : null}
          </mask>
          <filter id="pf-soft" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id="pf-earth" cx="0.38" cy="0.35" r="0.7">
            <stop offset="0" stopColor="#bfe6ff" />
            <stop offset="0.45" stopColor="#3f8fe0" />
            <stop offset="1" stopColor="#123a7a" />
          </radialGradient>
          <radialGradient id="pf-homeGlow">
            <stop offset="0" stopColor="#7fc8ff" stopOpacity={0.55} />
            <stop offset="1" stopColor="#7fc8ff" stopOpacity={0} />
          </radialGradient>
          <radialGradient id="pf-tunnel">
            <stop offset="0" stopColor={C.lightHot} stopOpacity={0.7} />
            <stop offset="1" stopColor={C.light} stopOpacity={0.15} />
          </radialGradient>
          <radialGradient id="pf-ballGlow">
            <stop offset="0.35" stopColor={C.light} stopOpacity={0.35} />
            <stop offset="1" stopColor={C.light} stopOpacity={0} />
          </radialGradient>
          <radialGradient id="pf-ball" cx="0.4" cy="0.35" r="0.75">
            <stop offset="0" stopColor="#2a3a66" />
            <stop offset="0.8" stopColor="#0b1430" />
            <stop offset="1" stopColor="#36507f" />
          </radialGradient>
          <radialGradient id="pf-galaxy">
            <stop offset="0" stopColor={C.lightHot} stopOpacity={0.9} />
            <stop offset="1" stopColor="#9fc3ff" stopOpacity={0} />
          </radialGradient>
        </defs>
        {layers}
        {ball}
      </Stage>
    </Space>
  );
};
