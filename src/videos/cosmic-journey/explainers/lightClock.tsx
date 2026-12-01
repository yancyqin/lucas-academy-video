// Explainer "lightClock" (script CJ102, 20 s): a clock made of light. A flash bounces between two mirrors at one constant
// speed; every arrival at a mirror is one tick: the mirror glints and a mark joins the row below. No words.
//
// The clock's pieces (mirrors, rails, flash, tick row) are exported for movingClock, so both explainers show the
// very same clock.
import type { FC } from "react";
import { C, Photon, Space, Stage, clamp01, lerp, rise, type ExplainerProps } from "../kit";

/** Mirror slab thickness (px); the slab sits outside the gap, its reflecting face is the line at `y`. */
export const MIRROR_T = 12;

/**
 * The flash as a triangle wave in linear time: it leaves the bottom mirror at t0 and crosses the gap once per `period`
 * seconds. Tick n (n ≥ 1) is the n-th arrival at a mirror (odd n: the top one, even n: the bottom one).
 */
export function bounce(t: number, t0: number, period: number, yTop: number, yBot: number) {
  if (t < t0) return { y: yBot, ticks: 0, started: false, sinceTop: Infinity, sinceBot: Infinity, sinceTick: Infinity };
  const s = (t - t0) / period;
  const ticks = Math.floor(s);
  const frac = s - ticks;
  const up = ticks % 2 === 0;
  const y = up ? lerp(yBot, yTop, frac) : lerp(yTop, yBot, frac);
  const lastTop = ticks % 2 === 1 ? ticks : ticks - 1; // the latest odd tick (top arrival), −1 if none yet
  const lastBot = ticks % 2 === 0 ? ticks : ticks - 1; // the latest even tick (0 = the ignition on the bottom mirror)
  return {
    y,
    ticks,
    started: true,
    sinceTop: lastTop >= 1 ? t - (t0 + lastTop * period) : Infinity,
    sinceBot: t - (t0 + lastBot * period),
    sinceTick: ticks >= 1 ? t - (t0 + ticks * period) : Infinity,
  };
}

/** 1 at the moment of a hit, fading quickly. */
export const glintOf = (since: number, tau = 0.32) => (Number.isFinite(since) && since >= 0 ? Math.exp(-since / tau) : 0);

/** One mirror: a polished slab outside the gap, its face a thin bright line at y; `glint` lights the hit point warm. */
export const Mirror: FC<{ x: number; y: number; w: number; face: "down" | "up"; glint?: number; hitX?: number; opacity?: number }> = ({
  x,
  y,
  w,
  face,
  glint = 0,
  hitX = x,
  opacity = 1,
}) => {
  const top = face === "down" ? y - MIRROR_T : y;
  return (
    <g opacity={opacity}>
      <rect x={x - w / 2} y={top} width={w} height={MIRROR_T} rx={MIRROR_T / 2} fill="url(#mirror)" stroke="rgba(255,255,255,0.55)" strokeWidth={1} />
      <line x1={x - w / 2 + 6} y1={y} x2={x + w / 2 - 6} y2={y} stroke="rgba(225,238,255,0.75)" strokeWidth={1.6} />
      {glint > 0.01 ? (
        <g>
          <ellipse cx={hitX} cy={y} rx={w * (0.18 + 0.12 * glint)} ry={7 + 9 * glint} fill={C.light} opacity={0.5 * glint} filter="url(#glow)" />
          <line x1={Math.max(x - w / 2 + 6, hitX - w * 0.32)} y1={y} x2={Math.min(x + w / 2 - 6, hitX + w * 0.32)} y2={y} stroke={C.lightHot} strokeWidth={2.4} opacity={glint} />
        </g>
      ) : null}
    </g>
  );
};

/** The light clock's frame: two faint rails holding the mirrors apart, then the two mirrors. */
export const ClockFrame: FC<{ x: number; yTop: number; yBot: number; w: number; glintTop?: number; glintBot?: number; opacity?: number; rail?: number }> = ({
  x,
  yTop,
  yBot,
  w,
  glintTop = 0,
  glintBot = 0,
  opacity = 1,
  rail = 0.2,
}) => (
  <g opacity={opacity}>
    {[-1, 1].map((s) => (
      <line key={s} x1={x + s * (w / 2 - 8)} y1={yTop - MIRROR_T} x2={x + s * (w / 2 - 8)} y2={yBot + MIRROR_T} stroke={`rgba(190,210,255,${rail})`} strokeWidth={1.5} />
    ))}
    <Mirror x={x} y={yTop} w={w} face="down" glint={glintTop} />
    <Mirror x={x} y={yBot} w={w} face="up" glint={glintBot} />
  </g>
);

/** A fading streak through past positions (head first), then the flash itself. */
export const Flash: FC<{ path: [number, number][]; r?: number; opacity?: number }> = ({ path, r = 9, opacity = 1 }) => {
  const [hx, hy] = path[0];
  const n = path.length - 1;
  return (
    <g opacity={opacity}>
      {path.slice(1).map(([x, y], i) => {
        const [px, py] = path[i];
        const k = 1 - i / n;
        return <line key={i} x1={px} y1={py} x2={x} y2={y} stroke={C.light} strokeWidth={1.5 + 5 * k} strokeLinecap="round" opacity={0.9 * Math.pow(k, 1.5)} />;
      })}
      <Photon x={hx} y={hy} r={r} />
    </g>
  );
};

/** Sample a motion backwards in time for <Flash>'s streak. */
export function pastPath(pos: (t: number) => [number, number], t: number, span: number, n = 8): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => pos(t - (span * i) / n));
}

/** Where mark i of a tick row sits: evenly spaced, with a small gap after every five (so rows can be counted). */
export const tickX = (x0: number, i: number, spacing: number, gap: number) => x0 + i * spacing + Math.floor(i / 5) * gap;

/** A row of tick marks: one warm mark per tick; the newest one pops in. */
export const TickRow: FC<{ x: number; y: number; n: number; since: number; spacing?: number; gap?: number; h?: number; opacity?: number }> = ({
  x,
  y,
  n,
  since,
  spacing = 34,
  gap = 16,
  h = 30,
  opacity = 1,
}) => (
  <g opacity={opacity}>
    {Array.from({ length: n }, (_, i) => {
      const xi = tickX(x, i, spacing, gap);
      const pop = i === n - 1 ? glintOf(since, 0.18) : 0;
      const hh = (h / 2) * (1 + 0.7 * pop);
      return (
        <g key={i}>
          {pop > 0.02 ? <circle cx={xi} cy={y} r={14 + 10 * pop} fill={C.light} opacity={0.35 * pop} filter="url(#glow)" /> : null}
          <line x1={xi} y1={y - hh} x2={xi} y2={y + hh} stroke={pop > 0.02 ? C.lightHot : C.light} strokeWidth={4} strokeLinecap="round" opacity={0.92} />
        </g>
      );
    })}
  </g>
);

/** Ignition: the flash is born on the bottom mirror with a small burst and a ring. */
export const Ignition: FC<{ x: number; y: number; since: number }> = ({ x, y, since }) => {
  if (since < 0 || since > 0.9) return null;
  const k = clamp01(since / 0.9);
  return (
    <g>
      <circle cx={x} cy={y} r={10 + 70 * k} fill="none" stroke={C.light} strokeWidth={2} opacity={0.7 * (1 - k)} />
      <circle cx={x} cy={y} r={26 * (1 - k)} fill={C.lightHot} opacity={0.5 * (1 - k)} filter="url(#glow)" />
    </g>
  );
};

// Layout (1920×1080; nothing below y = 920).
const X = 960;
const Y_TOP = 230;
const Y_BOT = 610;
const MW = 320;
const ROW_Y = 752;
const SPACING = 34;
const GAP = 16;
const ROW_MAX = 20;

export const LightClock: FC<ExplainerProps> = ({ t, dur }) => {
  // Beats as fractions of dur: the clock assembles, the flash is lit, it ticks to the end.
  const t0 = 0.13 * dur; // ignition
  const period = dur / 19; // one crossing = one tick (~1.05 s at 20 s; 16 ticks by the end)
  const shown = Math.floor((dur - t0) / period); // ticks by the end; the row is centred on that many
  const rowX = X - (tickX(0, shown - 1, SPACING, GAP) / 2);

  const appear = rise(t, 0.02 * dur, 0.1 * dur);
  const w = MW * lerp(0.35, 1, appear);
  const b = bounce(t, t0, period, Y_TOP, Y_BOT);
  const pos = (tt: number): [number, number] => [X, bounce(Math.max(t0, tt), t0, period, Y_TOP, Y_BOT).y];
  const streak = pastPath(pos, t, Math.min(0.22 * period, Math.max(0, t - t0)));
  // "Remember this clock": a slow push-in over the last beat.
  const push = lerp(1, 1.045, rise(t, 0.74 * dur, dur));
  const rail = lerp(0.2, 0.34, rise(t, 0.74 * dur, 0.9 * dur));

  return (
    <Space t={t}>
      <Stage>
        <g transform={`translate(${X} 470) scale(${push}) translate(${-X} -470)`}>
          <ClockFrame x={X} yTop={Y_TOP} yBot={Y_BOT} w={w} opacity={appear} rail={rail} glintTop={glintOf(b.sinceTop)} glintBot={b.ticks >= 2 ? glintOf(b.sinceBot) : 0} />
          {b.started ? (
            <>
              <Ignition x={X} y={Y_BOT} since={t - t0} />
              <Flash path={streak} opacity={rise(t, t0, t0 + 0.15)} />
            </>
          ) : null}
          <TickRow x={rowX} y={ROW_Y} n={Math.min(ROW_MAX, b.ticks)} since={b.sinceTick} spacing={SPACING} gap={GAP} />
        </g>
      </Stage>
    </Space>
  );
};
