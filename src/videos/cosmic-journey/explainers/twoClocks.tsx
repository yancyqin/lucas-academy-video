// Explainer "twoClocks" (script CJ203, 10 s): at 0.99 c, one hour on the ship is about seven hours back home.
// Two clock faces, no numerals: the ship's (cool, a small Droplet) and home's (warm, a small Earth).
//
// Computed: γ = 1/√(1 − 0.99²) = 7.0888. Both faces run on one shared progress p (0 → 1): the ship's hour hand turns
// p hours (exactly one at the end, its minute hand one full turn); home's turns γ·p hours (7.0888 at the end, its
// minute hand γ turns), so the ratio is γ at every instant. Hour marks light as the hour hands pass them: 1 against 7.
// Words on screen: `1 h` under the ship's clock, `7 h` under home's.
import type { FC } from "react";
import { C, Droplet, Label, Space, Stage, clamp01, rise, type ExplainerProps } from "../kit";
import { Earth, EarthDefs } from "./sunlight";

const BETA = 0.99;
const GAMMA = 1 / Math.sqrt(1 - BETA * BETA); // 7.0888

const R = 205;
const CY = 455;
const SHIP = { x: 600, color: C.ship };
const HOME = { x: 1320, color: C.light };

/** Smooth start and stop with a long even middle, 0 → 1. */
function sweep(p: number, r = 0.2) {
  const k = clamp01(p);
  if (k < r) return (k * k) / (2 * r * (1 - r));
  if (k > 1 - r) return 1 - ((1 - k) * (1 - k)) / (2 * r * (1 - r));
  return (k - r / 2) / (1 - r);
}

const DEG = Math.PI / 180;
const pol = (cx: number, a: number, rr: number): [number, number] => [cx + rr * Math.cos(a), CY + rr * Math.sin(a)];
/** Clock angle (radians, screen) of a hand that has turned `turns` full turns from 12. */
const ang = (turns: number) => -90 * DEG + turns * 2 * Math.PI;

const Face: FC<{ cx: number; color: string; hours: number; hoursBefore: number[]; opacity: number }> = ({ cx, color, hours, hoursBefore, opacity }) => {
  const hourA = ang(hours / 12);
  const minA = ang(hours);
  const arcR = R + 16;
  const [ax, ay] = pol(cx, hourA, arcR);
  const sweepDeg = (hours / 12) * 360;
  return (
    <g opacity={opacity}>
      <circle cx={cx} cy={CY} r={R} fill="rgba(8,14,30,0.72)" stroke={color} strokeWidth={3} opacity={0.9} />
      <circle cx={cx} cy={CY} r={R + 1} fill="none" stroke={color} strokeWidth={8} opacity={0.1} filter="url(#glow)" />
      {/* the hour hand's path so far: a luminous arc outside the rim */}
      {hours > 0.002 ? (
        <path
          d={`M${cx},${CY - arcR} A${arcR},${arcR} 0 ${sweepDeg > 180 ? 1 : 0} 1 ${ax},${ay}`}
          fill="none"
          stroke={color}
          strokeWidth={7}
          strokeLinecap="round"
          filter="url(#glow)"
        />
      ) : null}
      {Array.from({ length: 60 }, (_, i) => {
        if (i % 5 === 0) return null;
        const a = -90 * DEG + i * 6 * DEG;
        const [x0, y0] = pol(cx, a, R - 12);
        const [x1, y1] = pol(cx, a, R - 4);
        return <line key={`m${i}`} x1={x0} y1={y0} x2={x1} y2={y1} stroke="rgba(220,232,255,0.35)" strokeWidth={1.3} />;
      })}
      {Array.from({ length: 12 }, (_, i) => {
        const h = i === 0 ? 12 : i; // the mark at 12 is passed last
        const lit = hours >= h - 1e-6;
        const a = -90 * DEG + i * 30 * DEG;
        const [x0, y0] = pol(cx, a, R - 30);
        const [x1, y1] = pol(cx, a, R - 6);
        return <line key={`h${i}`} x1={x0} y1={y0} x2={x1} y2={y1} stroke={lit ? color : "rgba(220,232,255,0.6)"} strokeWidth={lit ? 6.5 : 4} strokeLinecap="round" filter={lit ? "url(#glow)" : undefined} />;
      })}
      {/* minute hand, with a faint blur of where it just was */}
      {hoursBefore.map((hb, i) => {
        const [x, y] = pol(cx, ang(hb), R * 0.8);
        return <line key={`g${i}`} x1={cx} y1={CY} x2={x} y2={y} stroke={color} strokeWidth={5} strokeLinecap="round" opacity={0.22 * (1 - i / hoursBefore.length)} />;
      })}
      <line x1={cx} y1={CY} x2={pol(cx, minA, R * 0.8)[0]} y2={pol(cx, minA, R * 0.8)[1]} stroke={color} strokeWidth={5} strokeLinecap="round" />
      <line x1={cx} y1={CY} x2={pol(cx, hourA, R * 0.5)[0]} y2={pol(cx, hourA, R * 0.5)[1]} stroke={C.ink} strokeWidth={11} strokeLinecap="round" />
      <circle cx={cx} cy={CY} r={10} fill={C.ink} />
      <circle cx={cx} cy={CY} r={4} fill={color} />
    </g>
  );
};

export const TwoClocks: FC<ExplainerProps> = ({ t, dur }) => {
  const a = 0.12 * dur;
  const b = 0.78 * dur;
  const p = (tt: number) => sweep((tt - a) / (b - a));
  const shipHours = p(t); // exactly 1 at the end
  const homeHours = GAMMA * p(t); // exactly γ at the end
  const blur = [1, 2, 3, 4].map((i) => t - i / 90);
  const appear = rise(t, 0.01 * dur, 0.09 * dur);
  const labels = rise(t, 0.79 * dur, 0.87 * dur);

  return (
    <Space t={t}>
      <Stage>
        <EarthDefs />
        <g opacity={appear}>
          <Droplet x={SHIP.x} y={CY - R - 72} len={130} />
          <Earth x={HOME.x} y={CY - R - 72} r={32} />
        </g>
        <Face cx={SHIP.x} color={SHIP.color} hours={shipHours} hoursBefore={blur.map((tt) => p(tt))} opacity={appear} />
        <Face cx={HOME.x} color={HOME.color} hours={homeHours} hoursBefore={blur.map((tt) => GAMMA * p(tt))} opacity={appear} />
      </Stage>
      <Label opacity={labels} style={{ left: SHIP.x - 200, width: 400, textAlign: "center", top: CY + R + 46 }}>
        1 h
      </Label>
      <Label opacity={labels} style={{ left: HOME.x - 200, width: 400, textAlign: "center", top: CY + R + 46 }}>
        7 h
      </Label>
    </Space>
  );
};
