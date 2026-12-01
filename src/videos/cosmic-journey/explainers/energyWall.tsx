// Explainer "energyWall" (CJ103): equal pushes buy smaller and smaller speed gains. COMPUTED: the hill is the real
// kinetic-energy curve E/mc² = γ − 1 = 1/√(1 − β²) − 1, speed β to the right (0 → 1 at the light-speed line), energy up.
// Every push adds the same ΔE = 0.25 mc² (one identical block on the energy tower, one equal rise); the Droplet's
// speed after n pushes is β = √(1 − 1/γ²) with γ = 1 + n·ΔE: 0.600, 0.745, 0.821, 0.866, 0.896, 0.917, 0.932, 0.943…
// Beats (fractions of dur, so ±30% still works):
//   0.00–0.11  the speed line, the warm light-speed line, the Droplet at rest; the hill draws in;
//   0.12–0.42  eight equal pushes, gains shrink (732 → 177 → 92 → 55 → 36 → 25 → 18 → 14 px);
//   0.43–0.52  pull back (vertical scale 200 → 45 px per mc²): the hill turns into a wall that runs up the light line;
//   0.53–0.70  push after push (24 more): the tower soars, the Droplet climbs the wall but hardly moves right;
//   0.71–0.84  close-up of the gap between the wall and the light line: two more pushes, the gap stays;
//   0.81–1.00  a photon runs up the light line itself (x pinned at β = 1), past the stuck Droplet; pull back, more photons.
import type { FC } from "react";
import { C, Droplet, H, Photon, Space, Stage, W, clamp01, easeOut, lerp, rise, type ExplainerProps } from "../kit";

const G = 850; // the speed line (β axis), y
const X0 = 390; // β = 0
const X1 = 1600; // β = 1: the light-speed line
const WX = X1 - X0;
const KA = 200; // px per mc² on the hill
const KB = 45; // px per mc² after the pull-back
const DE = 0.25; // every push: the same energy
const LEN = 116; // droplet length, px
const ZMAX = 7; // close-up zoom on the gap
const TOWER_X = 160;
const TOWER_W = 70;
const V_PHOTON = 1300; // px per second on screen at the nominal 30 s

const betaOf = (e: number) => Math.sqrt(1 - 1 / ((1 + e) * (1 + e)));
const energyOf = (b: number) => 1 / Math.sqrt(1 - b * b) - 1;

type Push = { s: number; d: number };
const PUSHES: Push[] = [
  ...Array.from({ length: 8 }, (_, i) => ({ s: 0.12 + i * 0.0375, d: 0.022 })),
  ...Array.from({ length: 24 }, (_, i) => ({ s: 0.535 + i * 0.007, d: 0.006 })),
  { s: 0.765, d: 0.014 },
  { s: 0.79, d: 0.014 },
];
const BETA_AT_PUSH = PUSHES.map((_, i) => betaOf((i + 1) * DE));

// Curve samples in E: uniform in β on the gentle part, geometric in E on the steep part (no long chords).
const CURVE_E: number[] = (() => {
  const out: number[] = [];
  for (let i = 0; i <= 60; i += 1) out.push(energyOf((0.9 * i) / 60));
  const e0 = energyOf(0.9);
  const e1 = 90;
  for (let i = 1; i <= 260; i += 1) out.push(e0 * Math.pow(e1 / e0, i / 260));
  return out;
})();

const PHOTONS = [0.81, 0.905, 0.93, 0.955, 0.98];

const energyAt = (u: number) => PUSHES.reduce((acc, p) => acc + DE * easeOut((u - p.s) / p.d), 0);

type P = [number, number];
const path = (pts: P[]) => (pts.length ? `M${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" L")}` : "");

export const EnergyWall: FC<ExplainerProps> = ({ t, dur }) => {
  const u = clamp01(t / dur);
  const k = lerp(KA, KB, rise(u, 0.43, 0.52));
  const E = energyAt(u);
  const b = betaOf(E);
  const gam = 1 + E;
  const plot = (beta: number, e: number): P => [X0 + beta * WX, G - k * e];
  const pD = plot(b, E);

  // Camera: identity, except the close-up on the gap between the wall and the light line.
  const z = 1 + (ZMAX - 1) * (rise(u, 0.712, 0.762) - rise(u, 0.845, 0.905));
  const m = (z - 1) / (ZMAX - 1);
  const F: P = [X1, pD[1]];
  const FT: P = [1060, 470];
  const cam = ([x, y]: P): P => [(x - F[0]) * z + lerp(F[0], FT[0], m), (y - F[1]) * z + lerp(F[1], FT[1], m)];

  const intro = rise(u, 0.0, 0.035);
  const drawn = rise(u, 0.025, 0.11);
  const nDraw = Math.max(2, Math.round(CURVE_E.length * drawn));
  const curve = CURVE_E.slice(0, nDraw).map((e) => cam(plot(betaOf(e), e)));
  const climbed = CURVE_E.filter((e) => e <= E).map((e) => cam(plot(betaOf(e), e)));
  climbed.push(cam(pD));
  const top = curve[curve.length - 1];
  const lineX = cam([X1, 0])[0];
  const ground = cam([0, G])[1];
  const hill = `${path(curve)} L${lineX.toFixed(1)},${Math.min(top[1], -50).toFixed(1)} L${lineX.toFixed(1)},${ground.toFixed(1)} Z`;

  // The Droplet rides the curve: rotated to the screen tangent (dE/dβ = γ³β), lifted along the outward normal.
  const tx = WX;
  const ty = -k * gam * gam * gam * b;
  const tl = Math.hypot(tx, ty);
  const tan: P = [tx / tl, ty / tl];
  const nrm: P = [tan[1], -tan[0]];
  const lenS = LEN * (1 + 0.55 * m);
  const onCurve = cam(pD);
  const lift = 0.2 * lenS + 2;
  const dc: P = [onCurve[0] + nrm[0] * lift, onCurve[1] + nrm[1] * lift];
  const rot = (Math.atan2(tan[1], tan[0]) * 180) / Math.PI;
  const tail: P = [dc[0] - tan[0] * (lenS / 2), dc[1] - tan[1] * (lenS / 2)];

  // The latest push's engine flash; through the rapid burst a steady flame (no strobing).
  let flash = 0.6 * (rise(u, 0.53, 0.545) - rise(u, 0.695, 0.712));
  PUSHES.forEach((p) => {
    const q = (u - p.s) / (p.d * 1.6);
    if (q >= 0 && q <= 1) flash = Math.max(flash, 1 - q);
  });

  // Energy tower: one identical block per push (it grows with the push).
  const blocks = PUSHES.map((p, i) => {
    const g = easeOut((u - p.s) / p.d);
    if (g <= 0) return null;
    const y0 = G - k * i * DE;
    const h = k * DE * g;
    const gap = Math.min(4, 0.18 * k * DE);
    const a = cam([TOWER_X, y0 - h + gap / 2]);
    const c = cam([TOWER_X + TOWER_W, y0 - gap / 2]);
    const fresh = clamp01(1 - (u - p.s) / (p.d * 2.5));
    return { x: a[0], y: a[1], w: c[0] - a[0], h: Math.max(0.5, c[1] - a[1]), fresh, i };
  }).filter((v): v is NonNullable<typeof v> => v !== null);
  const towerTop = cam([TOWER_X + TOWER_W, G - k * E]);

  const ticks = PUSHES.map((p, i) => ({ x: cam([X0 + BETA_AT_PUSH[i] * WX, G])[0], a: rise(u, p.s + p.d * 0.6, p.s + p.d * 1.2) })).filter((v) => v.a > 0);
  const gStart = cam([X0 - 120, G]);
  const gEnd = cam([X1 + 220, G]);
  const speedEnd = cam([pD[0], G]);

  // Photons on the light line itself (x pinned at β = 1). Flights are timed in u (as if dur were 30 s), so the
  // final frame looks the same at any duration.
  const photons = PHOTONS.map((s) => {
    const y0 = Math.min(H + 60, ground);
    const y = y0 - (u - s) * 30 * V_PHOTON;
    return { y, on: u >= s && y > -80 };
  }).filter((p) => p.on);
  const lineHeat = photons.length ? 1 : 0;

  const streak = clamp01((b - 0.2) / 0.8);

  return (
    <Space t={t}>
      <Stage>
        <defs>
          {/* user-space region: the kit's bbox-relative glow drops perfectly vertical/horizontal lines */}
          <filter id="ew-glow" filterUnits="userSpaceOnUse" x={-200} y={-200} width={W + 400} height={H + 400}>
            <feGaussianBlur stdDeviation="6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id="ew-hill" x1="0" y1="0" x2="0" y2={H} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={C.cool} stopOpacity={0.22} />
            <stop offset="1" stopColor={C.cool} stopOpacity={0.05} />
          </linearGradient>
          <linearGradient id="ew-block" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={C.cool} stopOpacity={0.55} />
            <stop offset="1" stopColor={C.ship} stopOpacity={0.3} />
          </linearGradient>
        </defs>
        <g opacity={intro}>
          {/* the hill: the region under E = γ − 1 */}
          <path d={hill} fill="url(#ew-hill)" opacity={rise(u, 0.05, 0.12)} />
          {/* the speed line */}
          <line x1={gStart[0]} y1={gStart[1]} x2={gEnd[0]} y2={gEnd[1]} stroke={C.line} strokeWidth={2} />
          <g filter="url(#ew-glow)">
            <line x1={cam([X0, G])[0]} y1={ground} x2={speedEnd[0]} y2={speedEnd[1]} stroke={C.ship} strokeWidth={4} strokeLinecap="round" opacity={0.85} />
          </g>
          {ticks.map((tk, i) => (
            <line key={i} x1={tk.x} y1={ground + 8} x2={tk.x} y2={ground + 26} stroke={C.ship} strokeWidth={2} opacity={0.75 * tk.a} />
          ))}
          {/* energy tower: identical blocks, one per push */}
          <g>
            {blocks.map((bl) => (
              <rect key={bl.i} x={bl.x} y={bl.y} width={bl.w} height={bl.h} rx={Math.min(6, bl.h / 3)} fill="url(#ew-block)" stroke={C.ship} strokeOpacity={0.5 + 0.5 * bl.fresh} strokeWidth={1.5} />
            ))}
          </g>
          <g filter="url(#ew-glow)">
            {blocks.filter((bl) => bl.fresh > 0).map((bl) => (
              <rect key={bl.i} x={bl.x} y={bl.y} width={bl.w} height={bl.h} rx={Math.min(6, bl.h / 3)} fill={C.ship} opacity={0.5 * bl.fresh} />
            ))}
          </g>
          {E > 0.001 ? <line x1={towerTop[0] + 10} y1={towerTop[1]} x2={onCurve[0]} y2={onCurve[1]} stroke={C.ship} strokeWidth={1.5} strokeDasharray="3 9" opacity={0.35} /> : null}
          {/* the curve: faint ahead, bright where the Droplet has climbed */}
          <path d={path(curve)} fill="none" stroke={C.ship} strokeWidth={2.5} opacity={0.42} strokeLinejoin="round" />
          <g filter="url(#ew-glow)">
            <path d={path(climbed)} fill="none" stroke={C.ship} strokeWidth={3.5} opacity={0.95} strokeLinejoin="round" strokeLinecap="round" />
          </g>
          {/* the light-speed line */}
          <g filter="url(#ew-glow)">
            <line x1={lineX} y1={-40} x2={lineX} y2={ground} stroke={C.light} strokeWidth={14} opacity={0.12 + 0.1 * lineHeat} />
            <line x1={lineX} y1={-40} x2={lineX} y2={ground} stroke={C.light} strokeWidth={3} opacity={0.95} />
          </g>
        </g>
        {/* the photons: at the speed of light without climbing anything */}
        {photons.map((p, i) => (
          <g key={i}>
            <defs>
              <linearGradient id={`ew-trail-${i}`} gradientUnits="userSpaceOnUse" x1={lineX} y1={p.y} x2={lineX} y2={p.y + 320}>
                <stop offset="0" stopColor={C.lightHot} stopOpacity={0.95} />
                <stop offset="1" stopColor={C.light} stopOpacity={0} />
              </linearGradient>
            </defs>
            <rect x={lineX - 5} y={p.y} width={10} height={320} rx={5} fill={`url(#ew-trail-${i})`} />
            <Photon x={lineX} y={p.y} r={11} />
          </g>
        ))}
        {/* the Droplet: speed streaks, engine flash, body */}
        <g opacity={intro}>
          {[-0.09, 0, 0.09].map((o, i) => {
            const sx = tail[0] + nrm[0] * o * lenS;
            const sy = tail[1] + nrm[1] * o * lenS;
            const L = (24 + 96 * streak) * (i === 1 ? 1 : 0.7);
            return <line key={i} x1={sx - tan[0] * 10} y1={sy - tan[1] * 10} x2={sx - tan[0] * (10 + L)} y2={sy - tan[1] * (10 + L)} stroke={C.ship} strokeWidth={2} strokeLinecap="round" opacity={0.4 * streak} />;
          })}
          {flash > 0 ? (
            <g filter="url(#ew-glow)" opacity={flash}>
              <ellipse cx={tail[0] - tan[0] * 14} cy={tail[1] - tan[1] * 14} rx={26 + 10 * flash} ry={12} transform={`rotate(${rot} ${tail[0] - tan[0] * 14} ${tail[1] - tan[1] * 14})`} fill={C.ship} opacity={0.55} />
              <circle cx={tail[0] - tan[0] * 6} cy={tail[1] - tan[1] * 6} r={9} fill="#ffffff" />
            </g>
          ) : null}
          <Droplet x={dc[0]} y={dc[1]} len={lenS} rot={rot} />
        </g>
      </Stage>
    </Space>
  );
};
