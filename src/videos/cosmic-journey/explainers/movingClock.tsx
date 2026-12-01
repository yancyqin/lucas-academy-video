// Explainer "movingClock" (script CJ201, 30 s): the light clock rides on the Droplet; seen from outside, its flash runs
// on a slant (a zigzag trail) while an identical clock at home ticks straight up and down. No words.
//
// Computed (β = 0.8, γ = 1/√(1−β²) = 5/3), in the outside frame, camera fixed:
//   - both flashes move at the same on-screen speed c along their own paths;
//   - the ship moves at β·c, so the ship's flash climbs at √(1−β²)·c = 0.6 c and every leg of the zigzag is a 3-4-5
//     triangle (rise L, run 4/3 L, slant 5/3 L);
//   - the home clock ticks every L/c, the ship's every γ·L/c: 3 ship ticks for every 5 home ticks (rows of marks);
//   - late beat: a heart on each side; the ship's beats γ times slower.
// The camera never pans (a pan would change the on-screen speeds); the ship wraps around instead, seamlessly: the seam
// is one clock-width wide, so the clock is never cut in two and its flash is out of sight for only that width. Every
// position is a function of t/dur only, so the picture holds if the narration changes dur.
import type { FC } from "react";
import { C, Droplet, Photon, Space, Stage, clamp01, lerp, rise, type ExplainerProps } from "../kit";
import { ClockFrame, Flash, Ignition, TickRow, bounce, glintOf, pastPath, MIRROR_T } from "./lightClock";
import { Earth, EarthDefs } from "./sunlight";

const BETA = 0.8;
const GAMMA = 1 / Math.sqrt(1 - BETA * BETA); // 5/3
const RISE = Math.sqrt(1 - BETA * BETA); // the slanted flash's vertical share of c: 0.6

const W = 1920;
const L = 170; // mirror gap, both clocks
const MW = 130; // mirror width, both clocks

// Home: the still clock on a small Earth, top left.
const HX = 200;
const H_TOP = 118;
const H_BOT = H_TOP + L;
const EARTH = { x: HX, y: H_BOT + MIRROR_T + 50, r: 46 };

// Tick rows (home above, ship below), top right.
const ROW_X = 556;
const ROW_HOME_Y = 170;
const ROW_SHIP_Y = 250;
const SPACING = 40;
const GAP = 18;
const ROW_MAX = 30;

// The ship lane.
const S_TOP = 470;
const S_BOT = S_TOP + L;
const SHIP_LEN = 380;
const HULL = SHIP_LEN * (0.68 / 3.5); // half-height at the thickest point
const CLOCK_DX = 0.222 * SHIP_LEN; // the clock stands on the thickest part of the hull (ahead of centre: round end first)
const SHIP_Y = S_BOT + MIRROR_T + HULL + 2;
const SPAN = W + MW; // the wrap period: the clock leaves on the right just as it enters on the left
const TRAVEL = 3510; // px the ship moves per dur (about 1.7 crossings)
const CLOCK_X0 = -MW / 2; // the ship's clock at t = 0, just left of the frame (its nose already in view)

/** The clock's on-screen x for an unwrapped x: in [−MW/2, W + MW/2). */
const wrapX = (x: number) => ((((x + MW / 2) % SPAN) + SPAN) % SPAN) - MW / 2;

/** A small heart (unit size ≈ 2 wide), centred. */
const HEART = "M0,0.78 C-0.55,0.38 -1,0.02 -1,-0.38 C-1,-0.86 -0.42,-1.06 0,-0.6 C0.42,-1.06 1,-0.86 1,-0.38 C1,0.02 0.55,0.38 0,0.78 Z";
const bump = (x: number, c: number, w: number) => Math.exp(-(((x - c) / w) ** 2));

/** A beating heart: lub-dub once per `period`, the whole shape of the beat stretched with the period. */
const Heart: FC<{ x: number; y: number; size: number; t: number; t0: number; period: number; opacity: number }> = ({ x, y, size, t, t0, period, opacity }) => {
  if (opacity <= 0.001) return null;
  const s = Math.max(0, t - t0) / period;
  const ph = s - Math.floor(s);
  const pulse = bump(ph, 0.04, 0.06) + 0.6 * bump(ph, 0.24, 0.06);
  const k = 1 + 0.3 * pulse;
  const ring = clamp01(ph / 0.55);
  return (
    <g opacity={opacity}>
      {t >= t0 && ring < 1 ? <circle cx={x} cy={y} r={size * (1.1 + 1.6 * ring)} fill="none" stroke={C.pink} strokeWidth={2} opacity={0.55 * (1 - ring)} /> : null}
      <g transform={`translate(${x} ${y}) scale(${size * k})`}>
        <path d={HEART} fill={C.pink} opacity={0.35 + 0.4 * pulse} filter="url(#glow)" />
        <path d={HEART} fill={C.pink} stroke="#ffd0de" strokeWidth={0.06} />
      </g>
    </g>
  );
};

export const MovingClock: FC<ExplainerProps> = ({ t, dur }) => {
  // Speeds from the layout: the ship moves TRAVEL px per dur; light is faster by 1/β.
  const v = TRAVEL / dur; // ship, px/s
  const c = v / BETA; // light, px/s, both flashes
  const T0 = L / c; // home tick
  const TS = L / (RISE * c); // ship tick = γ·T0
  const ts = 0.1 * dur; // both flashes are lit together

  const clockX = (tt: number) => CLOCK_X0 + v * tt; // the clock (and its flash), unwrapped
  const cx = wrapX(clockX(t)); // on screen
  const offset = cx - clockX(t); // the current wrap shift (a multiple of SPAN)
  const sx = cx - CLOCK_DX; // the ship's centre on screen

  const home = bounce(t, ts, T0, H_TOP, H_BOT);
  const ship = bounce(t, ts, TS, S_TOP, S_BOT);
  const homePos = (tt: number): [number, number] => [HX, bounce(Math.max(ts, tt), ts, T0, H_TOP, H_BOT).y];
  const shipPos = (tt: number): [number, number] => [clockX(Math.max(ts, tt)) + offset, bounce(Math.max(ts, tt), ts, TS, S_TOP, S_BOT).y];

  // The zigzag: one straight leg per ship tick, drawn where the flash really went (outside frame). A pass's zigzag stays
  // until the ship wraps around, then fades, so the picture starts clean for the next pass.
  const passOf = (tt: number) => Math.floor((clockX(tt) + MW / 2) / SPAN);
  const pass = passOf(t);
  const passStart = (SPAN * pass - MW / 2 - CLOCK_X0) / v; // when the current pass began
  const legs: { x1: number; y1: number; x2: number; y2: number }[] = [];
  if (t > ts) {
    for (let m = 0; m <= ship.ticks; m += 1) {
      const ta = ts + m * TS;
      const tb = Math.min(t, ts + (m + 1) * TS);
      legs.push({
        x1: clockX(ta),
        y1: m % 2 === 0 ? S_BOT : S_TOP,
        x2: clockX(tb),
        y2: bounce(tb, ts, TS, S_TOP, S_BOT).y,
      });
    }
  }
  const legOpacity = (p: number) => (p === pass ? 1 : p === pass - 1 ? 1 - rise(t, passStart, passStart + 0.05 * dur) : 0);

  // "A slanted path is longer": once, a ghost flash leaves with the real one and goes straight across the gap at the
  // same speed c. It arrives after T0; the real flash, on the slant, needs γ·T0.
  const mRace = Math.ceil((0.41 * dur - ts) / TS);
  const rA = ts + mRace * TS;
  const rB = rA + TS;
  const raceOn = t >= rA;
  const rX0 = clockX(rA);
  const rX1 = clockX(rB);
  const rFrom = mRace % 2 === 0 ? S_BOT : S_TOP;
  const rTo = mRace % 2 === 0 ? S_TOP : S_BOT;
  const ghostK = clamp01((t - rA) / T0);
  const ghostY = lerp(rFrom, rTo, ghostK);
  const realK = clamp01((t - rA) / TS);
  const raceFade = 1 - rise(t, 0.7 * dur, 0.76 * dur);
  const raceShift = wrapX(rX0) - rX0;

  // Hearts (late beat).
  const th = 0.8 * dur;
  const heartIn = rise(t, th - 0.03 * dur, th + 0.02 * dur);
  const beatHome = 0.85; // s: a resting heart at home (~70 a minute)
  const beatShip = GAMMA * beatHome;

  const appear = rise(t, 0.005 * dur, 0.06 * dur);
  const rowsIn = rise(t, 0.04 * dur, 0.1 * dur);
  const mount = rise(t, 0.02 * dur, 0.08 * dur);
  const drop = lerp(-36, 0, mount);

  return (
    <Space t={t} drift={0}>
      <Stage>
        <EarthDefs />

        {/* home: the still clock standing on the Earth */}
        <g opacity={appear}>
          <line x1={HX} y1={H_BOT + MIRROR_T} x2={HX} y2={EARTH.y - EARTH.r} stroke="rgba(190,210,255,0.35)" strokeWidth={2} />
          <Earth x={EARTH.x} y={EARTH.y} r={EARTH.r} />
          <ClockFrame x={HX} yTop={H_TOP} yBot={H_BOT} w={MW} glintTop={glintOf(home.sinceTop)} glintBot={home.ticks >= 2 ? glintOf(home.sinceBot) : 0} />
          {home.started ? (
            <>
              <Ignition x={HX} y={H_BOT} since={t - ts} />
              <Flash path={pastPath(homePos, t, Math.min(0.22 * T0, t - ts))} />
            </>
          ) : null}
        </g>
        <Heart x={EARTH.x + EARTH.r + 44} y={EARTH.y} size={17} t={t} t0={th} period={beatHome} opacity={heartIn} />

        {/* tick rows: home (Earth) above, ship (Droplet) below */}
        <g opacity={rowsIn}>
          <Earth x={ROW_X - 58} y={ROW_HOME_Y} r={15} />
          <Droplet x={ROW_X - 58} y={ROW_SHIP_Y} len={64} />
          <TickRow x={ROW_X} y={ROW_HOME_Y} n={Math.min(ROW_MAX, home.ticks)} since={home.sinceTick} spacing={SPACING} gap={GAP} />
          <TickRow x={ROW_X} y={ROW_SHIP_Y} n={Math.min(ROW_MAX, ship.ticks)} since={ship.sinceTick} spacing={SPACING} gap={GAP} />
        </g>

        {/* the zigzag the ship's flash leaves behind; the copy shifted back n wraps is what pass n left on screen */}
        {[0, 1, 2, 3].map((n) => {
          const o = legOpacity(n);
          return o > 0.01 ? (
            <g key={n} transform={`translate(${-n * SPAN} 0)`} opacity={o}>
              {legs.map((g, i) => (
                <line key={i} x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} stroke={C.light} strokeWidth={2.4} strokeLinecap="round" opacity={0.62} />
              ))}
            </g>
          ) : null;
        })}

        {/* the race: straight (ghost) against slanted (real), same speed */}
        {raceOn && raceFade > 0.01 ? (
          <g opacity={raceFade} transform={`translate(${raceShift} 0)`}>
            <line x1={rX0 - 30} y1={rTo} x2={rX1 + 30} y2={rTo} stroke="rgba(255,217,138,0.35)" strokeWidth={1.5} strokeDasharray="2 9" strokeLinecap="round" />
            <line x1={rX0} y1={rFrom} x2={rX0} y2={ghostY} stroke={C.light} strokeWidth={3} strokeDasharray="10 8" opacity={0.8} />
            <line x1={rX0} y1={rFrom} x2={lerp(rX0, rX1, realK)} y2={lerp(rFrom, rTo, realK)} stroke={C.lightHot} strokeWidth={4.5} strokeLinecap="round" opacity={0.9} filter="url(#glow)" />
            <circle cx={rX0} cy={rFrom} r={6} fill={C.lightHot} />
            <Photon x={rX0} y={ghostY} r={7} opacity={ghostK < 1 ? 0.75 : 0.45 + 0.4 * glintOf(t - rA - T0, 0.4)} />
            {ghostK >= 1 ? <circle cx={rX0} cy={rTo} r={10 + 26 * (1 - glintOf(t - rA - T0, 0.35))} fill="none" stroke={C.light} strokeWidth={2} opacity={0.6 * glintOf(t - rA - T0, 0.35)} /> : null}
          </g>
        ) : null}

        {/* the ship, its clock on its back, and (late) a porthole with the crew's heart; drawn again one wrap period
            either side, so the nose comes in on the left while the tail is still leaving on the right */}
        {[-1, 0, 1].map((k) => (k === 1 && pass < 1 ? null : (
          <g key={k} transform={`translate(${k * SPAN} 0)`}>
            <g transform={`translate(0 ${drop})`} opacity={mount}>
              <ClockFrame x={cx} yTop={S_TOP} yBot={S_BOT} w={MW} glintTop={glintOf(ship.sinceTop)} glintBot={ship.ticks >= 2 ? glintOf(ship.sinceBot) : 0} />
            </g>
            <Droplet x={sx} y={SHIP_Y} len={SHIP_LEN} />
            {heartIn > 0.001 ? (
              <g opacity={heartIn}>
                <circle cx={sx + 0.1 * SHIP_LEN} cy={SHIP_Y} r={27} fill="#081020" stroke="rgba(235,242,255,0.85)" strokeWidth={2.5} />
              </g>
            ) : null}
            <Heart x={sx + 0.1 * SHIP_LEN} y={SHIP_Y + 1} size={15} t={t} t0={th} period={beatShip} opacity={heartIn} />
            {ship.started ? (
              <>
                <Ignition x={wrapX(clockX(ts))} y={S_BOT} since={t - ts} />
                <Flash path={pastPath(shipPos, t, Math.min(0.12 * TS, t - ts))} />
              </>
            ) : null}
          </g>
        )))}
      </Stage>
    </Space>
  );
};
