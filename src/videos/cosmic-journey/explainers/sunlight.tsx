// Explainer "sunlight" (script CJ101, 30 s): light is the fastest thing there is, yet it still takes time.
//   ~0–0.33  a photon circles the Earth exactly 7.5 times in one sweep (one second of light, slowed down), a row of
//            eight pips counting the laps: seven full, the eighth half;
//   ~0.33–1  pull back: the Sun at left, the Earth at right. A pulse leaves the Sun at one constant speed; a dial with
//            no numerals turns through 8 minutes while it travels (8 minute marks light, the second hand turns 8
//            times). It arrives, the Earth's day side (facing the Sun) lights up, and `8 min` appears.
// The only words on screen: `8 min`.
import type { FC } from "react";
import { C, Label, Photon, Space, Stage, clamp01, lerp, rise, type ExplainerProps } from "../kit";

/** Gradients and the clip the <Earth> needs. Put once inside an <svg> that draws Earths. */
export const EarthDefs: FC = () => (
  <defs>
    <radialGradient id="cjEarth-ocean" cx="0.36" cy="0.32" r="0.8">
      <stop offset="0" stopColor="#4d92e0" />
      <stop offset="0.55" stopColor="#1d4c93" />
      <stop offset="1" stopColor="#0b1e44" />
    </radialGradient>
    <linearGradient id="cjEarth-dark" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stopColor="#02040b" stopOpacity="0" />
      <stop offset="0.45" stopColor="#02040b" stopOpacity="0" />
      <stop offset="0.6" stopColor="#02040b" stopOpacity="1" />
      <stop offset="1" stopColor="#02040b" stopOpacity="1" />
    </linearGradient>
    <linearGradient id="cjEarth-warm" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stopColor="#fff6dd" stopOpacity="0.75" />
      <stop offset="0.3" stopColor="#ffe6b0" stopOpacity="0.32" />
      <stop offset="0.52" stopColor="#ffd98a" stopOpacity="0" />
    </linearGradient>
    <clipPath id="cjEarth-clip" clipPathUnits="userSpaceOnUse">
      <circle cx={0} cy={0} r={1} />
    </clipPath>
  </defs>
);

const LAND = [
  "M-0.62,-0.55 C-0.35,-0.75 -0.05,-0.62 -0.12,-0.38 C-0.18,-0.18 -0.42,-0.22 -0.48,0.02 C-0.55,0.25 -0.78,0.1 -0.82,-0.15 C-0.86,-0.35 -0.8,-0.45 -0.62,-0.55 Z",
  "M0.15,-0.2 C0.4,-0.3 0.62,-0.12 0.55,0.12 C0.5,0.35 0.32,0.6 0.15,0.55 C0,0.5 0.05,0.25 -0.02,0.1 C-0.08,-0.05 0,-0.15 0.15,-0.2 Z",
  "M0.35,-0.78 C0.55,-0.82 0.8,-0.6 0.72,-0.45 C0.62,-0.3 0.4,-0.42 0.3,-0.55 C0.22,-0.65 0.25,-0.75 0.35,-0.78 Z",
  "M-0.45,0.45 C-0.3,0.4 -0.15,0.55 -0.25,0.7 C-0.35,0.82 -0.55,0.7 -0.45,0.45 Z",
];

/**
 * The Earth, a small blue world. `night` darkens it (0 = evenly lit, 1 = in the dark); `day` then lights the
 * hemisphere facing left (towards the Sun), with a soft terminator and a warm limb.
 */
export const Earth: FC<{ x: number; y: number; r: number; night?: number; day?: number; opacity?: number }> = ({ x, y, r, night = 0, day = 0, opacity = 1 }) => (
  <g opacity={opacity}>
    <circle cx={x} cy={y} r={r * 1.1} fill={C.cool} opacity={0.12} filter="url(#glow)" />
    <g transform={`translate(${x} ${y}) scale(${r})`}>
      <circle r={1} fill="url(#cjEarth-ocean)" />
      <g clipPath="url(#cjEarth-clip)">
        {LAND.map((d, i) => (
          <path key={i} d={d} fill="#5aa37f" opacity={0.6} />
        ))}
        {night > 0 ? <rect x={-1} y={-1} width={2} height={2} fill="#02040b" opacity={0.85 * night * (1 - day)} /> : null}
        {night > 0 && day > 0 ? <rect x={-1} y={-1} width={2} height={2} fill="url(#cjEarth-dark)" opacity={0.85 * night * day} /> : null}
        {day > 0 ? <rect x={-1} y={-1} width={2} height={2} fill="url(#cjEarth-warm)" opacity={day} /> : null}
      </g>
      <circle r={1} fill="none" stroke="rgba(160,215,255,0.7)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" opacity={1 - 0.6 * night * (1 - day)} />
      {day > 0 ? <path d="M0,-1 A1,1 0 0 0 0,1" fill="none" stroke={C.lightHot} strokeWidth={3.5} vectorEffect="non-scaling-stroke" opacity={0.8 * day} /> : null}
    </g>
  </g>
);

/** Trapezoidal speed: ramp up over `r`, cruise, ramp down; 0 → 1. */
function sweep(p: number, r = 0.15) {
  const k = clamp01(p);
  if (k < r) return (k * k) / (2 * r * (1 - r));
  if (k > 1 - r) return 1 - ((1 - k) * (1 - k)) / (2 * r * (1 - r));
  return (k - r / 2) / (1 - r);
}

/** A pip filled from the left by fraction q (0..1). */
function pipFill(cx: number, cy: number, r: number, q: number) {
  if (q >= 0.999) return `M${cx - r},${cy} A${r},${r} 0 1 0 ${cx + r},${cy} A${r},${r} 0 1 0 ${cx - r},${cy} Z`;
  const xc = -r + 2 * r * clamp01(q);
  const h = Math.sqrt(Math.max(0, r * r - xc * xc));
  return `M${cx + xc},${cy - h} A${r},${r} 0 ${q > 0.5 ? 1 : 0} 0 ${cx + xc},${cy + h} Z`;
}

const LAPS = 7.5;
const DIAL = { x: 960, y: 250, r: 98 };
const MINUTES = 8;

export const Sunlight: FC<ExplainerProps> = ({ t, dur }) => {
  // Beat 1: the lap sweep.
  const a = 0.035 * dur;
  const b = 0.29 * dur;
  const sOf = (tt: number) => sweep((tt - a) / (b - a));
  const theta0 = -Math.PI / 2; // starts at the top, ends at the bottom: half-way round
  const thetaOf = (tt: number) => theta0 + LAPS * 2 * Math.PI * sOf(tt);
  const laps = LAPS * sOf(t);

  // Pull back.
  const k = rise(t, 0.33 * dur, 0.43 * dur);
  const earth = { x: lerp(960, 1690, k), y: lerp(430, 540, k), r: lerp(165, 70, k) };
  const orbitR = earth.r * 1.2;
  const beat1 = 1 - rise(t, 0.3 * dur, 0.36 * dur);
  const sun = { x: lerp(-460, 110, k), y: 540, r: 220 };

  // Beat 2: the pulse, at one constant speed, and the dial on the same clock.
  const ta = 0.46 * dur;
  const tb = 0.86 * dur;
  const q = clamp01((t - ta) / (tb - ta));
  const xs = sun.x + sun.r + 16;
  const xe = earth.x - earth.r - 4;
  const head = lerp(xs, xe, q);
  const minutes = MINUTES * q;
  const dialIn = rise(t, 0.4 * dur, 0.45 * dur);
  const day = rise(t, tb, tb + 0.035 * dur);
  const night = 0.85 * k;
  const labelIn = rise(t, tb + 0.02 * dur, tb + 0.06 * dur);

  // The photon's trail: the arc it covered in the last 0.4 s, as a smooth fading arc.
  const th = thetaOf(t);
  const dth = Math.min(1.6 * Math.PI, th - thetaOf(t - 0.4));
  const N = 40;
  const P = (ang: number): [number, number] => [earth.x + orbitR * Math.cos(ang), earth.y + orbitR * Math.sin(ang)];
  const [px, py] = P(th);

  const pol = (ang: number, rr: number): [number, number] => [DIAL.x + rr * Math.cos(ang), DIAL.y + rr * Math.sin(ang)];
  const deg = Math.PI / 180;
  const minAng = -90 * deg + minutes * 6 * deg;
  const secAng = -90 * deg + minutes * 2 * Math.PI;
  const arcEnd = pol(minAng, DIAL.r + 12);

  return (
    <Space t={t}>
      <Stage>
        <EarthDefs />
        <defs>
          <radialGradient id="sunlight-sun" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#fffaf0" />
            <stop offset="0.55" stopColor="#ffe6a6" />
            <stop offset="0.85" stopColor="#ffc26a" />
            <stop offset="1" stopColor="#ff9f4a" />
          </radialGradient>
          <radialGradient id="sunlight-corona" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0.4" stopColor="#ffd98a" stopOpacity={0.55} />
            <stop offset="0.5" stopColor="#ffc979" stopOpacity={0.22} />
            <stop offset="0.7" stopColor="#ffb866" stopOpacity={0.06} />
            <stop offset="1" stopColor="#ffb866" stopOpacity={0} />
          </radialGradient>
          <linearGradient id="sunlight-beam" gradientUnits="userSpaceOnUse" x1={xs} y1={0} x2={Math.max(xs + 1, head)} y2={0}>
            <stop offset="0" stopColor={C.light} stopOpacity={0.25} />
            <stop offset="1" stopColor={C.lightHot} stopOpacity={0.95} />
          </linearGradient>
        </defs>

        {/* the Sun */}
        {k > 0.001 ? (
          <g>
            <circle cx={sun.x} cy={sun.y} r={sun.r * 2.2} fill="url(#sunlight-corona)" />
            <circle cx={sun.x} cy={sun.y} r={sun.r} fill="url(#sunlight-sun)" filter="url(#glow)" />
            {t >= ta ? <circle cx={xs - 10} cy={sun.y} r={30 + 50 * (1 - Math.exp(-(t - ta) / 0.4))} fill={C.lightHot} opacity={0.6 * Math.exp(-(t - ta) / 0.5)} filter="url(#glow)" /> : null}
          </g>
        ) : null}

        {/* the beam: from the Sun to the pulse's head */}
        {t >= ta ? (
          <g>
            <line x1={xs} y1={sun.y} x2={head} y2={sun.y} stroke={C.light} strokeWidth={12} opacity={0.08} strokeLinecap="round" />
            <line x1={xs} y1={sun.y} x2={head} y2={sun.y} stroke="url(#sunlight-beam)" strokeWidth={3} strokeLinecap="round" />
          </g>
        ) : null}

        <Earth x={earth.x} y={earth.y} r={earth.r} night={night} day={day} />

        {/* arrival */}
        {t >= tb ? <circle cx={xe} cy={sun.y} r={14 + 60 * (1 - Math.exp(-(t - tb) / 0.4))} fill="none" stroke={C.lightHot} strokeWidth={2} opacity={0.7 * Math.exp(-(t - tb) / 0.5)} /> : null}
        {t >= ta ? <Photon x={head} y={sun.y} r={10} opacity={1 - rise(t, tb, tb + 0.4)} /> : null}

        {/* beat 1: the orbit, the photon and its trail, the lap pips */}
        {beat1 > 0.001 ? (
          <g opacity={beat1}>
            <circle cx={earth.x} cy={earth.y} r={orbitR} fill="none" stroke={C.line} strokeWidth={1.5} strokeDasharray="3 9" />
            {t > a
              ? Array.from({ length: N }, (_, i) => {
                  const a1 = th - (dth * i) / N;
                  const a0 = th - (dth * (i + 1)) / N;
                  const [x0, y0] = P(a0);
                  const [x1, y1] = P(a1);
                  const w = 1 - i / N;
                  return <path key={i} d={`M${x0},${y0} A${orbitR},${orbitR} 0 0 1 ${x1},${y1}`} fill="none" stroke={C.light} strokeWidth={1.5 + 6 * w} strokeLinecap="butt" opacity={0.85 * Math.pow(w, 1.6)} />;
                })
              : null}
            <Photon x={px} y={py} r={10} opacity={rise(t, 0.01 * dur, 0.03 * dur)} />
            {Array.from({ length: 8 }, (_, i) => {
              const cx = 960 + (i - 3.5) * 46;
              const cy = 720;
              const fill = clamp01(laps - i);
              return (
                <g key={i} opacity={rise(t, 0.015 * dur, 0.04 * dur)}>
                  <circle cx={cx} cy={cy} r={10} fill="none" stroke={C.light} strokeWidth={1.6} opacity={0.45} />
                  {fill > 0.001 ? <path d={pipFill(cx, cy, 10, fill)} fill={C.light} opacity={0.95} /> : null}
                </g>
              );
            })}
          </g>
        ) : null}

        {/* the dial: no numerals; the minute hand turns through 8 minute marks, the second hand turns 8 times */}
        {dialIn > 0.001 ? (
          <g opacity={dialIn}>
            <circle cx={DIAL.x} cy={DIAL.y} r={DIAL.r} fill="rgba(10,16,32,0.6)" stroke="rgba(220,232,255,0.45)" strokeWidth={2} />
            {minutes > 0.01 ? (
              <path
                d={`M${DIAL.x},${DIAL.y - DIAL.r - 12} A${DIAL.r + 12},${DIAL.r + 12} 0 0 1 ${arcEnd[0]},${arcEnd[1]}`}
                fill="none"
                stroke={C.light}
                strokeWidth={6}
                strokeLinecap="round"
                filter="url(#glow)"
              />
            ) : null}
            {Array.from({ length: 60 }, (_, i) => {
              const ang = -90 * deg + i * 6 * deg;
              const big = i % 5 === 0;
              const lit = i >= 1 && i <= Math.floor(minutes + 1e-6);
              const [x0, y0] = pol(ang, DIAL.r - (big ? 16 : 9));
              const [x1, y1] = pol(ang, DIAL.r - 3);
              return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke={lit ? C.lightHot : "rgba(220,232,255,0.5)"} strokeWidth={lit ? 3.2 : big ? 2.4 : 1.3} strokeLinecap="round" />;
            })}
            <line x1={DIAL.x} y1={DIAL.y} x2={pol(secAng, DIAL.r * 0.86)[0]} y2={pol(secAng, DIAL.r * 0.86)[1]} stroke={C.light} strokeWidth={1.6} strokeLinecap="round" opacity={0.85} />
            <line x1={DIAL.x} y1={DIAL.y} x2={pol(minAng, DIAL.r * 0.72)[0]} y2={pol(minAng, DIAL.r * 0.72)[1]} stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
            <circle cx={DIAL.x} cy={DIAL.y} r={6} fill={C.ink} />
          </g>
        ) : null}
      </Stage>
      <Label opacity={labelIn} style={{ left: DIAL.x + DIAL.r + 44, top: DIAL.y - 38 }}>
        8 min
      </Label>
    </Space>
  );
};
