// The cosmic-journey film's explainer kit (COSMIC-JOURNEY.md, "Explainers"): one look for all ten animations.
//
// Rules every explainer follows (owner, 2026-11-29):
//   - no words on screen, except the script's 屏幕文字 cells, in English, set with <Label>;
//   - computed, not eyeballed: a speed, a ratio or a curve the narration states is drawn from the formula;
//   - deterministic: a pure function of `t` (seconds since the explainer began), no Math.random, no Date;
//   - the bottom 160 px are the subtitle band: nothing important there;
//   - dark space, thin luminous lines, one warm accent (light / photons) and one cool accent (matter / the ship).
import type { CSSProperties, FC, ReactNode } from "react";
import { AbsoluteFill } from "remotion";

export type ExplainerProps = { t: number; dur: number };

export const W = 1920;
export const H = 1080;
export const SAFE_BOTTOM = 160;

export const C = {
  night: "#04060c",
  deep: "#0a0f1e",
  ink: "#eef2fb",
  muted: "#8d97b0",
  line: "rgba(190, 210, 255, 0.22)",
  light: "#ffd98a",        // photons, sunlight, flashes
  lightHot: "#fff6dd",
  ship: "#9fdcff",         // the droplet, matter, the crew
  cool: "#5aa9ff",
  violet: "#a98bff",       // dark matter, invisible ink
  pink: "#ff8fb4",
  red: "#ff6b5a",
  green: "#7fe0a8",
};
export const FONT = '"Avenir Next", "Helvetica Neue", Helvetica, sans-serif';

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (x: number) => {
  const k = clamp01(x);
  return k * k * (3 - 2 * k);
};
export const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
export const easeIn = (x: number) => Math.pow(clamp01(x), 3);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** 0 → 1 over [a, b]. */
export const rise = (t: number, a: number, b: number) => ease((t - a) / Math.max(1e-6, b - a));
/** In over `inn` s from a, out over `out` s before b. */
export const win = (t: number, a: number, b: number, inn = 0.5, out = 0.5) => Math.min(rise(t, a, a + inn), 1 - rise(t, b - out, b));

/** A seeded generator for fixed layouts (positions are chosen once, never per frame). */
export function seeded(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Deep space behind every explainer: a soft vignette and a few faint fixed stars that drift very slowly. */
const BG_STARS = (() => {
  const r = seeded(4407);
  return Array.from({ length: 180 }, () => ({ x: r() * W, y: r() * H, s: 0.5 + r() * r() * 1.6, a: 0.12 + r() * 0.35, d: 0.3 + r() }));
})();
export const Space: FC<{ t: number; children?: ReactNode; drift?: number; glow?: string }> = ({ t, children, drift = 4, glow = "#101a33" }) => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 42%, ${glow} 0%, ${C.night} 72%)` }}>
    <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
      {BG_STARS.map((s, i) => (
        <circle key={i} cx={(((s.x - t * drift * s.d) % W) + W) % W} cy={s.y} r={s.s} fill="#dfe8ff" opacity={s.a} />
      ))}
    </svg>
    {children}
  </AbsoluteFill>
);

/** The film's only on-screen words: the script's screen-text cells, English, light and quiet. */
export const Label: FC<{ children: ReactNode; opacity?: number; style?: CSSProperties; size?: number }> = ({ children, opacity = 1, style, size = 56 }) => (
  <div
    style={{
      position: "absolute",
      fontFamily: FONT,
      fontWeight: 500,
      fontSize: size,
      letterSpacing: "0.04em",
      color: C.ink,
      opacity,
      // a dark halo first (the fog and the island glow are bright), then the cool glow for dark skies
      textShadow: "0 0 3px rgba(0,0,0,0.55), 0 0 18px rgba(0,0,0,0.5), 0 0 26px rgba(120, 170, 255, 0.28), 0 2px 10px rgba(0,0,0,0.8)",
      whiteSpace: "nowrap",
      ...style,
    }}
  >
    {children}
  </div>
);

/** SVG <defs> most explainers want: a soft glow filter and the droplet's mirror gradient. Put once inside an <svg>. */
export const Defs: FC = () => (
  <defs>
    {/* user-space regions: a bounding-box region is empty for a perfectly straight horizontal/vertical line, which
        would then vanish under the filter */}
    <filter id="glow" filterUnits="userSpaceOnUse" x={-W} y={-H} width={3 * W} height={3 * H}>
      <feGaussianBlur stdDeviation="6" result="b" />
      <feMerge>
        <feMergeNode in="b" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
    <filter id="bigGlow" filterUnits="userSpaceOnUse" x={-W} y={-H} width={3 * W} height={3 * H}>
      <feGaussianBlur stdDeviation="18" result="b" />
      <feMerge>
        <feMergeNode in="b" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
    <linearGradient id="mirror" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#ffffff" />
      <stop offset="0.35" stopColor="#b9c6dc" />
      <stop offset="0.55" stopColor="#4c5a74" />
      <stop offset="0.8" stopColor="#c7d3e6" />
      <stop offset="1" stopColor="#6f7d96" />
    </linearGradient>
  </defs>
);

/**
 * The Droplet, side view, ROUND end leading (to +x unless `flip`; owner 2026-11-30 「水滴飞船还是大头朝前吧」, it was
 * the pointed end through v3): the film's 3.5 m teardrop, the same profile as the shader ship (r ∝ sin u · sin^1.6(u/2)).
 * `len` is its length in px; x, y its centre; the thickest part is 0.222·len ahead of the centre.
 */
export function dropletPath(len: number, steps = 64) {
  const m = 1.6;
  const raw = (u: number) => Math.sin(u) * Math.pow(Math.sin(u / 2), m);
  let peak = 0;
  for (let i = 0; i <= 400; i += 1) peak = Math.max(peak, raw((Math.PI * i) / 400));
  const R = len * (0.68 / 3.5);
  const top: string[] = [];
  const bottom: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const u = (Math.PI * i) / steps;
    const x = -(len / 2) * Math.cos(u); // u = 0: the point, at −len/2 (the tail)
    const r = (R * raw(u)) / peak;
    top.push(`${x.toFixed(2)},${(-r).toFixed(2)}`);
    bottom.push(`${x.toFixed(2)},${r.toFixed(2)}`);
  }
  return `M${top.join(" L")} L${bottom.reverse().join(" L")} Z`;
}
export const Droplet: FC<{ x: number; y: number; len: number; flip?: boolean; opacity?: number; rot?: number }> = ({ x, y, len, flip = false, opacity = 1, rot = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${flip ? -1 : 1} 1)`} opacity={opacity}>
    <path d={dropletPath(len)} fill="url(#mirror)" stroke="rgba(255,255,255,0.65)" strokeWidth={Math.max(1, len / 160)} />
  </g>
);

/** A photon: a bright warm point with a halo. */
export const Photon: FC<{ x: number; y: number; r?: number; color?: string; opacity?: number }> = ({ x, y, r = 9, color = C.light, opacity = 1 }) => (
  <g opacity={opacity}>
    <circle cx={x} cy={y} r={r * 3.2} fill={color} opacity={0.16} />
    <circle cx={x} cy={y} r={r * 1.7} fill={color} opacity={0.35} />
    <circle cx={x} cy={y} r={r} fill={C.lightHot} />
  </g>
);

/** Shared stage: a full-frame SVG with the defs in place. */
export const Stage: FC<{ children: ReactNode; style?: CSSProperties }> = ({ children, style }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0, ...style }}>
    <Defs />
    {children}
  </svg>
);

/** Placeholder for an explainer that is not built yet (the review cut shows where it goes). */
export const Pending: FC<ExplainerProps & { name: string; about: string }> = ({ t, name, about }) => (
  <Space t={t}>
    <div style={{ position: "absolute", left: 120, top: 120, fontFamily: FONT, color: C.muted, fontSize: 30, lineHeight: 1.5 }}>
      <div style={{ color: C.light, fontSize: 22, letterSpacing: "0.2em" }}>EXPLAINER · NOT BUILT YET</div>
      <div style={{ color: C.ink, fontSize: 44, marginTop: 12 }}>{name}</div>
      <div style={{ maxWidth: 1300, marginTop: 12 }}>{about}</div>
    </div>
  </Space>
);
