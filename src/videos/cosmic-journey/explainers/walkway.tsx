// Explainer "walkway" (CJ603): "There's another idea, too. At the airport, a moving walkway carries you along while
// you stand still. What if space itself could carry a ship like that? Squeeze the space in front of it, stretch the
// space behind it, and ride the wave. Scientists call it a warp bubble."
//
// Beat 1, an airport moving walkway in side view: a traveller stands still (legs never move), the belt's pallets and
// the handrail carry them along past the fixed floor tiles and ceiling lamps. Beat 2, the walkway stops and its
// pallets stretch into the lines of space. Beat 3, the Droplet sits still in a bubble; the space ahead of it is
// squeezed, the space behind it stretched, and the whole pattern travels, carrying the ship. No words.
//
// COMPUTED: the lines of space are a rest lattice x_i = x0 + i·S0, drawn at X = x + D, with D = κ·f(r) and Alcubierre's
// shape function f(r) = [tanh σ(r+R) − tanh σ(r−R)] / (2 tanh σR), r = |(x, y) − (xs, ys)|. The local spacing is
// then S0·(1 + ∂D/∂x) = S0·(1 + κ ∂f/∂x): smallest just ahead of the bubble, largest just behind it, normal far away
// and inside. With R = 170 px, σ = 0.013 /px, κ = 108 px (κ·max|f′| = 0.72): spacing ×0.28 at the front wall,
// ×1.72 at the back wall, ×1.00 at the centre and far away; the map stays monotone (lines never cross).
//
// Pure function of (t, dur): every beat is a fraction of dur.
import type { FC, ReactElement } from "react";
import { C, Droplet, Space, Stage, W, clamp01, ease, lerp, rise, type ExplainerProps } from "../kit";

// ---- Beats, as fractions of dur --------------------------------------------------------------------------------
const B = {
  sceneIn: [0, 0.05] as const,
  beltStop: [0.36, 0.44] as const, // the walkway slows to a stop (the traveller with it)
  walkwayOut: [0.38, 0.47] as const, // walkway, traveller and airport fade away
  stretch: [0.42, 0.51] as const, // the pallets stretch into lines of space
  gridIn: [0.44, 0.53] as const, // the cross lines and the outer lines fade in
  shipIn: [0.48, 0.54] as const, // the droplet and its bubble appear
  squeeze: [0.53, 0.6] as const, // space ahead is squeezed
  stretchBack: [0.59, 0.66] as const, // space behind is stretched
  ride: [0.63, 1.0] as const, // the wave travels, carrying the ship
};

// ---- Warp numbers (see header) ---------------------------------------------------------------------------------
const R = 170;
const SIGMA = 0.013;
const TANH_SR = Math.tanh(SIGMA * R);
const shape = (r: number) => (Math.tanh(SIGMA * (r + R)) - Math.tanh(SIGMA * (r - R))) / (2 * TANH_SR);
const KAPPA = 108; // 0.72 / max|f′|, max|f′| = σ / (2 tanh σR) = 0.00665 /px
const S0 = 42; // lattice spacing = pallet spacing

// ---- Walkway layout --------------------------------------------------------------------------------------------
const BELT_Y = 724; // belt top = the traveller's feet
const PERSON_SCALE = 1.3;
const BELT_H = 20;
const X0 = 120;
const X1 = 1800; // belt span 1680 = 40 × S0, so the pallets land exactly on the lattice when the belt stops
const SPAN = X1 - X0;
const RAIL_Y = Math.round(BELT_Y - 133 * PERSON_SCALE); // the traveller's hand rests on it
const FLOOR_Y = 800;
const BELT_V = 3250; // px per unit u (≈ 217 px/s at 15 s)
const PERSON_X0 = 230;

/** How far the belt has moved by u (constant speed, then an eased stop). */
function beltOffset(u: number) {
  const [a, b] = B.beltStop;
  if (u <= a) return BELT_V * u;
  const k = clamp01((u - a) / (b - a));
  // ∫ (1 − smoothstep) over [0, k]
  const integ = k - (k * k * k - (k * k * k * k) / 2);
  return BELT_V * (a + (b - a) * integ);
}
const OFFSET_END = beltOffset(1);
const PHASE = (((X0 + OFFSET_END) % S0) + S0) % S0; // where the lattice sits once the belt has stopped

// ---- Bubble path -----------------------------------------------------------------------------------------------
const XS0 = 300; // bubble centre (rest-lattice coordinates) when it appears
const XS1 = 1420; // ... at the end
const YS = 470;
function rideProgress(u: number) {
  // speed ramps up over the first quarter of the ride, then holds: integrate numerically (exact enough, repeatable)
  const [a, b] = B.ride;
  if (u <= a) return 0;
  const N = 240;
  let acc = 0;
  let tot = 0;
  for (let i = 0; i < N; i += 1) {
    const k = (i + 0.5) / N;
    const v = rise(k, 0, 0.28);
    tot += v;
    if (a + (b - a) * k <= u) acc += v;
  }
  return acc / tot;
}

// ---- The traveller ---------------------------------------------------------------------------------------------
const Traveller: FC<{ x: number; y: number; t: number }> = ({ x, y, t }) => {
  const body = { fill: "rgba(159, 220, 255, 0.16)", stroke: C.ship, strokeWidth: 2.6 };
  const blink = (t % 3.7) > 3.55 ? 0.3 : 1;
  return (
    <g transform={`translate(${x.toFixed(2)} ${y}) scale(${PERSON_SCALE})`}>
      {/* the suitcase, carried along too */}
      <g>
        <line x1={-92} y1={-92} x2={-92} y2={-126} stroke={C.violet} strokeWidth={3} />
        <line x1={-74} y1={-92} x2={-74} y2={-126} stroke={C.violet} strokeWidth={3} />
        <line x1={-96} y1={-126} x2={-70} y2={-126} stroke={C.violet} strokeWidth={5} strokeLinecap="round" />
        <rect x={-112} y={-92} width={56} height={80} rx={9} fill="rgba(169, 139, 255, 0.14)" stroke={C.violet} strokeWidth={2.6} />
        <line x1={-102} y1={-70} x2={-66} y2={-70} stroke={C.violet} strokeWidth={1.6} opacity={0.6} />
        <circle cx={-100} cy={-6} r={6} fill={C.night} stroke={C.violet} strokeWidth={2} />
        <circle cx={-68} cy={-6} r={6} fill={C.night} stroke={C.violet} strokeWidth={2} />
      </g>
      {/* back arm, holding the suitcase */}
      <line x1={-6} y1={-182} x2={-80} y2={-128} stroke={C.ship} strokeWidth={15} strokeLinecap="round" opacity={0.55} />
      <circle cx={-82} cy={-126} r={8} {...body} />
      {/* legs, standing still */}
      <rect x={-16} y={-108} width={20} height={102} rx={9} {...body} />
      <rect x={-2} y={-108} width={20} height={102} rx={9} {...body} />
      <ellipse cx={-2} cy={-5} rx={16} ry={6} fill={C.ship} opacity={0.55} />
      <ellipse cx={14} cy={-5} rx={16} ry={6} fill={C.ship} opacity={0.75} />
      {/* body */}
      <rect x={-28} y={-200} width={54} height={100} rx={20} {...body} />
      {/* front arm, hand on the rail */}
      <line x1={10} y1={-182} x2={40} y2={-136} stroke={C.ship} strokeWidth={15} strokeLinecap="round" opacity={0.75} />
      <circle cx={42} cy={-133} r={8} {...body} />
      {/* head */}
      <circle cx={2} cy={-234} r={30} {...body} />
      <path d="M-26,-240 Q-20,-268 8,-266 Q24,-264 30,-250" fill="none" stroke={C.ship} strokeWidth={5} strokeLinecap="round" opacity={0.7} />
      <ellipse cx={17} cy={-238} rx={3.4} ry={3.6 * blink} fill={C.ink} />
      <path d="M11,-222 Q19,-215 26,-224" fill="none" stroke={C.ink} strokeWidth={2.6} strokeLinecap="round" />
    </g>
  );
};

// ---- The explainer ---------------------------------------------------------------------------------------------
export const Walkway: FC<ExplainerProps> = ({ t, dur }) => {
  const u = t / dur;
  const sceneO = rise(u, B.sceneIn[0], B.sceneIn[1]);
  const walkO = sceneO * (1 - rise(u, B.walkwayOut[0], B.walkwayOut[1]));
  const off = beltOffset(u);
  const stretch = rise(u, B.stretch[0], B.stretch[1]);
  const gridO = rise(u, B.gridIn[0], B.gridIn[1]);
  const shipO = rise(u, B.shipIn[0], B.shipIn[1]);
  const aFront = rise(u, B.squeeze[0], B.squeeze[1]);
  const aBack = rise(u, B.stretchBack[0], B.stretchBack[1]);
  const xs = lerp(XS0, XS1, rideProgress(u));
  const shipX = xs + KAPPA / 2; // the displayed bubble is centred half a shift ahead of xs (f(R) ≈ 1/2)

  /** Displacement of the rest point (x, y): the warp, switched on front-first then back. */
  const disp = (x: number, y: number) => {
    if (aFront <= 0) return 0;
    const dx = x - xs;
    const f = shape(Math.hypot(dx, y - YS));
    const h = ease(0.5 + dx / R); // 0 behind the centre, 1 ahead of it (the seam hides inside the bubble)
    return KAPPA * f * (aFront * h + aBack * (1 - h));
  };

  // ---- the walkway (beat 1) ----
  const walkway: ReactElement[] = [];
  if (walkO > 0.001) {
    // pallets: bright ticks on the belt, moving with it
    for (let i = 0; i < SPAN / S0; i += 1) {
      const x = X0 + ((((i * S0 + off) % SPAN) + SPAN) % SPAN);
      const edge = Math.min(clamp01((x - X0) / 30), clamp01((X1 - x) / 30));
      walkway.push(<line key={`p${i}`} x1={x} y1={BELT_Y + 3} x2={x} y2={BELT_Y + BELT_H - 3} stroke={C.ink} strokeWidth={2.4} opacity={0.75 * edge} />);
    }
    // handrail marks, moving at the same speed
    const RAIL_GAP = 70;
    const railSpan = X1 - X0 - 60;
    for (let i = 0; i < railSpan / RAIL_GAP; i += 1) {
      const x = X0 + 30 + ((((i * RAIL_GAP + off) % railSpan) + railSpan) % railSpan);
      walkway.push(<line key={`r${i}`} x1={x - 9} y1={RAIL_Y} x2={x + 9} y2={RAIL_Y} stroke={C.ink} strokeWidth={3} strokeLinecap="round" opacity={0.6} />);
    }
  }

  // ---- the lines of space (beats 2–3) ----
  const lines: ReactElement[] = [];
  const crossLines: ReactElement[] = [];
  const TOP = 120;
  const BOT = 880;
  if (stretch > 0) {
    const y0 = lerp(BELT_Y + 3, TOP, stretch);
    const y1 = lerp(BELT_Y + BELT_H - 3, BOT, stretch);
    const NSEG = 64;
    for (let i = -6; i * S0 + PHASE < W + KAPPA + 60; i += 1) {
      const x = PHASE + i * S0;
      const onBelt = x >= X0 - 1 && x <= X1 + 1;
      const o = onBelt ? 1 : gridO;
      if (o <= 0.001) continue;
      const pts: string[] = [];
      for (let k = 0; k <= NSEG; k += 1) {
        const y = lerp(y0, y1, k / NSEG);
        pts.push(`${(x + disp(x, y)).toFixed(2)},${y.toFixed(1)}`);
      }
      lines.push(<polyline key={i} points={pts.join(" ")} fill="none" stroke="#c4d6ff" strokeWidth={1.8} opacity={0.62 * o} />);
    }
    for (let j = -8; j <= 9; j += 1) {
      const y = YS + j * S0;
      if (y < TOP || y > BOT) continue;
      crossLines.push(<line key={j} x1={0} y1={y} x2={W} y2={y} stroke="#c4d6ff" strokeWidth={1} opacity={0.2 * gridO} />);
    }
  }

  // marks that ride inside the bubble with the ship (its own little patch of space, like the belt under the traveller)
  const pocket: ReactElement[] = [];
  for (let i = -2; i <= 2; i += 1)
    for (let j = -2; j <= 2; j += 1) {
      const px = shipX + i * S0;
      const py = YS + j * S0;
      const d = Math.hypot(px - shipX, py - YS);
      if (d > R * 0.78 || j === 0) continue; // keep the droplet's own row clear
      pocket.push(<circle key={`${i},${j}`} cx={px} cy={py} r={2.2} fill={C.ship} opacity={0.55} />);
    }

  return (
    <Space t={t}>
      <Stage>
        <defs>
          <radialGradient id="ww-hole">
            <stop offset="0" stopColor="#000" stopOpacity={1} />
            <stop offset="0.72" stopColor="#000" stopOpacity={1} />
            <stop offset="0.93" stopColor="#000" stopOpacity={0} />
          </radialGradient>
          <mask id="ww-mask" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={1080}>
            <rect x={0} y={0} width={W} height={1080} fill="#fff" />
            <circle cx={shipX} cy={YS} r={R} fill="url(#ww-hole)" opacity={shipO} />
          </mask>
          <linearGradient id="ww-band" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity={0} />
            <stop offset="0.1" stopColor="#fff" stopOpacity={1} />
            <stop offset="0.9" stopColor="#fff" stopOpacity={1} />
            <stop offset="1" stopColor="#fff" stopOpacity={0} />
          </linearGradient>
          <mask id="ww-edges" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={1080}>
            <rect x={0} y={TOP} width={W} height={BOT - TOP} fill="url(#ww-band)" />
          </mask>
          <radialGradient id="ww-bubble">
            <stop offset="0" stopColor={C.ship} stopOpacity={0.02} />
            <stop offset="0.8" stopColor={C.ship} stopOpacity={0.07} />
            <stop offset="1" stopColor={C.ship} stopOpacity={0.2} />
          </radialGradient>
          <radialGradient id="ww-lamp">
            <stop offset="0" stopColor={C.light} stopOpacity={0.5} />
            <stop offset="1" stopColor={C.light} stopOpacity={0} />
          </radialGradient>
        </defs>

        {/* ---- the airport: fixed lamps, fixed floor tiles, the walkway ---- */}
        <g opacity={walkO}>
          <line x1={0} y1={150} x2={W} y2={150} stroke={C.line} strokeWidth={1.5} />
          {[200, 560, 920, 1280, 1640].map((lx) => (
            <g key={lx}>
              <ellipse cx={lx} cy={168} rx={90} ry={34} fill="url(#ww-lamp)" />
              <line x1={lx - 46} y1={156} x2={lx + 46} y2={156} stroke={C.light} strokeWidth={4} strokeLinecap="round" opacity={0.85} />
            </g>
          ))}
          {/* floor */}
          <line x1={0} y1={FLOOR_Y} x2={W} y2={FLOOR_Y} stroke={C.ink} strokeWidth={2} opacity={0.5} />
          {Array.from({ length: 15 }, (_, i) => 40 + i * 140).map((fx) => (
            <line key={fx} x1={fx} y1={FLOOR_Y} x2={fx - 26} y2={FLOOR_Y + 40} stroke={C.ink} strokeWidth={1.4} opacity={0.3} />
          ))}
          {/* balustrade glass (fixed joints) and the walkway body */}
          <rect x={X0 + 30} y={RAIL_Y + 6} width={SPAN - 60} height={BELT_Y - RAIL_Y - 6} fill="rgba(159, 200, 255, 0.05)" stroke={C.line} strokeWidth={1.2} />
          {Array.from({ length: 7 }, (_, i) => X0 + 30 + ((i + 1) * (SPAN - 60)) / 8).map((jx) => (
            <line key={jx} x1={jx} y1={RAIL_Y + 6} x2={jx} y2={BELT_Y} stroke={C.line} strokeWidth={1.2} />
          ))}
          <rect x={X0 + 14} y={RAIL_Y - 7} width={SPAN - 28} height={14} rx={7} fill="rgba(120, 150, 200, 0.18)" stroke={C.ink} strokeWidth={1.8} opacity={0.75} />
          <path
            d={`M${X0 - 40},${FLOOR_Y} L${X0},${BELT_Y} L${X1},${BELT_Y} L${X1 + 40},${FLOOR_Y} Z`}
            fill="rgba(140, 170, 230, 0.07)"
            stroke={C.ink}
            strokeWidth={1.8}
            opacity={0.8}
          />
          <line x1={X0} y1={BELT_Y + BELT_H} x2={X1} y2={BELT_Y + BELT_H} stroke={C.ink} strokeWidth={1.4} opacity={0.5} />
          {walkway}
          <Traveller x={PERSON_X0 + off} y={BELT_Y} t={t} />
        </g>

        {/* ---- the lines of space ---- */}
        <g mask="url(#ww-edges)">
          <g mask="url(#ww-mask)">
            {crossLines}
            {lines}
          </g>
        </g>

        {/* ---- the bubble and the droplet, standing still inside it ---- */}
        {shipO > 0.001 ? (
          <g opacity={shipO}>
            <circle cx={shipX} cy={YS} r={R} fill="url(#ww-bubble)" />
            <circle cx={shipX} cy={YS} r={R} fill="none" stroke={C.ship} strokeWidth={2} opacity={0.35} filter="url(#glow)" />
            {pocket}
            <Droplet x={shipX} y={YS} len={150} />
          </g>
        ) : null}
      </Stage>
    </Space>
  );
};
