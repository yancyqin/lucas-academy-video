// Explainer "timeArrow" (CJ605): "And going back in time? As far as we know, no ship ever can. Time has only one
// direction: forward." One luminous arrow that only points forward. Chevrons and light pulses ride it rightward, the
// film's journey sits on it as tiny beads (quantum jitter, photon fog, a pink dawn bubble, the cosmic web, a spiral
// galaxy, one yellow island galaxy), all drifting forward. A small Droplet riding along turns back, stalls against
// the flow, turns forward again and rides on. No words.
//
// Pure function of (t, dur): the choreography is laid out in u = t / dur, so it keeps its shape if dur changes.
import type { FC, ReactElement } from "react";
import { C, Droplet, Photon, Space, Stage, clamp01, ease, lerp, rise, seeded, type ExplainerProps } from "../kit";

// ---- Beats, as fractions of dur --------------------------------------------------------------------------------
const B = {
  arrowDraw: [0.02, 0.2] as const, // the shaft draws on, left to right
  head: [0.15, 0.24] as const, // the head lights up
  flowIn: [0.08, 0.22] as const, // chevrons and pulses begin to stream
  icons: [0.06, 0.3] as const, // the six journey beads appear one by one
  shipIn: [0.13, 0.19] as const, // the droplet fades in, already riding forward
  slow: [0.22, 0.27] as const, // it slows down...
  turnBack: [0.27, 0.36] as const, // ...and turns round to face the past
  push: [0.36, 0.48] as const, // tries to go back; the flow stops it
  turnFwd: [0.48, 0.6] as const, // turns forward again
  resume: [0.6, 0.72] as const, // and speeds back up with the flow
  glow: [0.7, 0.95] as const, // calm: the arrow brightens a little
};

// ---- Layout (px) -----------------------------------------------------------------------------------------------
const Y = 470; // the arrow's line
const XL = 130; // tail
const XR = 1730; // where the shaft meets the head
const HEAD = 70; // head length
const SHIP_Y = Y - 58; // the droplet rides just above the line
const SHIP_LEN = 92;
const FLOW = 230; // chevron speed, px/s
const CHEV_GAP = 118;

// ---- Ship kinematics, integrated in u-space (px per unit u) ----------------------------------------------------
const V_RIDE = 2300; // riding speed
const V_TURN = 1150; // speed through the first turn (radius ≈ V_TURN·Δu/π ≈ 33 px)
const V_BACK_TURN = 620; // speed through the second turn
const V_END = 2100; // riding speed at the end

function heading(u: number) {
  if (u < B.turnBack[0]) return 0;
  if (u < B.turnBack[1]) return -180 * ease((u - B.turnBack[0]) / (B.turnBack[1] - B.turnBack[0])); // via "up"
  if (u < B.turnFwd[0]) return -180;
  if (u < B.turnFwd[1]) return -180 - 180 * ease((u - B.turnFwd[0]) / (B.turnFwd[1] - B.turnFwd[0])); // via "down"
  return -360;
}
function speed(u: number) {
  if (u < B.slow[0]) return V_RIDE;
  if (u < B.turnBack[0]) return lerp(V_RIDE, V_TURN, rise(u, B.slow[0], B.slow[1]));
  if (u < B.turnBack[1]) return V_TURN;
  if (u < B.push[1]) {
    // pushing against the flow: the speed bleeds away to a stall
    const k = (u - B.push[0]) / (B.push[1] - B.push[0]);
    return V_TURN * Math.pow(1 - clamp01(k), 2);
  }
  if (u < B.turnFwd[1]) return V_BACK_TURN * rise(u, B.turnFwd[0], B.turnFwd[0] + 0.05);
  return lerp(V_BACK_TURN, V_END, rise(u, B.resume[0], B.resume[1]));
}

const SHIP_X0 = 300;
const DU = 0.0005;
/** Position and heading of the droplet at u (integrated from the moment it appears, so it is exact and repeatable). */
function shipAt(u: number) {
  let x = SHIP_X0;
  let y = SHIP_Y;
  let uu = B.shipIn[0];
  while (uu < u - 1e-9) {
    const du = Math.min(DU, u - uu);
    const um = uu + du / 2;
    const h = (heading(um) * Math.PI) / 180;
    const s = speed(um);
    x += s * Math.cos(h) * du;
    y += s * Math.sin(h) * du;
    uu += du;
  }
  return { x, y, h: heading(u) };
}
const LOOP_END = shipAt(B.turnFwd[1]);
const SETTLE: [number, number] = [B.turnFwd[1], B.resume[1] + 0.06];
/** After the loop the droplet sits a little off its riding line; ease it back while it rides forward. */
function shipPose(u: number) {
  const p = shipAt(u);
  if (u <= SETTLE[0]) return p;
  const dy = (SHIP_Y - LOOP_END.y) * rise(u, SETTLE[0], SETTLE[1]);
  // The small vertical correction tilts the nose with it, so the pointed end still leads the true path.
  const dk = (rise(u + 0.002, SETTLE[0], SETTLE[1]) - rise(u - 0.002, SETTLE[0], SETTLE[1])) / 0.004;
  const vy = (SHIP_Y - LOOP_END.y) * dk;
  const tilt = (Math.atan2(vy, Math.max(1, speed(u))) * 180) / Math.PI;
  return { x: p.x, y: p.y + dy, h: p.h + tilt };
}

/** The kit's Droplet keeps its mirror highlight on top: pointing left uses the mirrored droplet, and the two are
 * cross-faded through the vertical so the highlight never pops. */
const Ship: FC<{ x: number; y: number; h: number; len: number; opacity: number }> = ({ x, y, h, len, opacity }) => {
  let a = ((h % 360) + 360) % 360; // 0..360, 0 = right
  if (a > 180) a -= 360; // -180..180
  const left = ease((Math.abs(a) - 70) / 40); // 0 when pointing right, 1 when pointing left
  const rotLeft = a > 0 ? a - 180 : a + 180;
  return (
    <g opacity={opacity}>
      {left < 1 ? <Droplet x={x} y={y} len={len} rot={a} /> : null}
      {left > 0 ? <Droplet x={x} y={y} len={len} rot={rotLeft} flip opacity={left} /> : null}
    </g>
  );
};

// ---- Journey beads ---------------------------------------------------------------------------------------------
const BEAD_X = [300, 540, 780, 1020, 1260, 1500];
const BEAD_DRIFT = 150; // px over the whole explainer
const WEB = (() => {
  const r = seeded(605);
  const nodes = Array.from({ length: 9 }, () => ({ x: (r() - 0.5) * 64, y: (r() - 0.5) * 46 }));
  const edges: [number, number][] = [];
  for (let i = 0; i < nodes.length; i += 1)
    for (let j = i + 1; j < nodes.length; j += 1) {
      const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
      if (d < 30) edges.push([i, j]);
    }
  return { nodes, edges };
})();

function spiralArm(phase: number, turn: number) {
  const pts: string[] = [];
  for (let i = 0; i <= 40; i += 1) {
    const th = (i / 40) * 2.4 * Math.PI;
    const r = 3.2 * Math.exp(0.24 * th);
    const a = th + phase + turn;
    pts.push(`${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a) * 0.55).toFixed(2)}`);
  }
  return `M${pts.join(" L")}`;
}

const Bead: FC<{ i: number; x: number; y: number; t: number; o: number }> = ({ i, x, y, t, o }) => {
  let body: ReactElement;
  switch (i) {
    case 0: {
      // quantum seed: a dot that cannot sit still
      const jx = (s: number) => 4 * Math.sin(37 * s) + 2.5 * Math.sin(61 * s + 1.3);
      const jy = (s: number) => 4 * Math.cos(43 * s + 0.4) + 2.5 * Math.sin(29 * s + 2.1);
      body = (
        <g>
          {[0.18, 0.12, 0.06].map((d, k) => (
            <circle key={k} cx={jx(t - d)} cy={jy(t - d)} r={3.5} fill={C.ink} opacity={0.12 + k * 0.08} />
          ))}
          <circle cx={jx(t)} cy={jy(t)} r={11} fill={C.ink} opacity={0.18} />
          <circle cx={jx(t)} cy={jy(t)} r={5} fill="#ffffff" />
        </g>
      );
      break;
    }
    case 1: {
      // photon fog: a soft warm puff
      const b = 1 + 0.06 * Math.sin(t * 2.1);
      body = (
        <g>
          <circle cx={-10} cy={3} r={20 * b} fill="url(#ta-fog)" />
          <circle cx={9} cy={-4} r={22 * b} fill="url(#ta-fog)" />
          <circle cx={2} cy={8} r={16 * b} fill="url(#ta-fog)" />
          <circle cx={0} cy={0} r={34 * b} fill="url(#ta-fog)" opacity={0.6} />
        </g>
      );
      break;
    }
    case 2: {
      // cosmic dawn: a pink bubble
      const b = 1 + 0.04 * Math.sin(t * 1.7 + 1);
      body = (
        <g>
          <circle cx={0} cy={0} r={22 * b} fill={C.pink} opacity={0.14} />
          <circle cx={0} cy={0} r={22 * b} fill="none" stroke={C.pink} strokeWidth={2.4} />
          <path d={`M${-13 * b},${-9 * b} A ${16 * b} ${16 * b} 0 0 1 ${-2 * b},${-17 * b}`} fill="none" stroke="#ffffff" strokeWidth={2} opacity={0.7} strokeLinecap="round" />
        </g>
      );
      break;
    }
    case 3: {
      // cosmic web: knots and threads
      body = (
        <g>
          {WEB.edges.map(([a, b2], k) => (
            <line key={k} x1={WEB.nodes[a].x} y1={WEB.nodes[a].y} x2={WEB.nodes[b2].x} y2={WEB.nodes[b2].y} stroke={C.violet} strokeWidth={1.6} opacity={0.75} />
          ))}
          {WEB.nodes.map((n, k) => (
            <circle key={k} cx={n.x} cy={n.y} r={2.6} fill="#e6dcff" />
          ))}
        </g>
      );
      break;
    }
    case 4: {
      // the Milky Way: a two-armed spiral
      const turn = t * 0.25;
      body = (
        <g>
          <ellipse cx={0} cy={0} rx={34} ry={19} fill="url(#ta-disc)" />
          <path d={spiralArm(0, turn)} fill="none" stroke="#cfe3ff" strokeWidth={2} strokeLinecap="round" opacity={0.9} />
          <path d={spiralArm(Math.PI, turn)} fill="none" stroke="#cfe3ff" strokeWidth={2} strokeLinecap="round" opacity={0.9} />
          <ellipse cx={0} cy={0} rx={6} ry={4} fill={C.lightHot} />
        </g>
      );
      break;
    }
    default: {
      // one yellow island galaxy
      body = (
        <g transform="rotate(-18)">
          <ellipse cx={0} cy={0} rx={32} ry={17} fill="url(#ta-yellow)" />
          <ellipse cx={0} cy={0} rx={7} ry={4.5} fill={C.lightHot} />
        </g>
      );
    }
  }
  return (
    <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)})`} opacity={o}>
      <circle cx={0} cy={0} r={44} fill="url(#ta-socket)" />
      {body}
    </g>
  );
};

// ---- The explainer ---------------------------------------------------------------------------------------------
export const TimeArrow: FC<ExplainerProps> = ({ t, dur }) => {
  const u = t / dur;
  const tip = lerp(XL, XR, rise(u, B.arrowDraw[0], B.arrowDraw[1]));
  const headO = rise(u, B.head[0], B.head[1]);
  const flowO = rise(u, B.flowIn[0], B.flowIn[1]);
  const glow = rise(u, B.glow[0], B.glow[1]);

  // chevrons: born at the tail, absorbed by the head, never ahead of the drawn tip
  const chevrons: ReactElement[] = [];
  const off = (t * FLOW) % CHEV_GAP;
  for (let k = -1; k < (XR - XL) / CHEV_GAP + 1; k += 1) {
    const x = XL + off + k * CHEV_GAP;
    if (x < XL || x > XR - 10 || x > tip - 6) continue;
    const edge = Math.min(clamp01((x - XL) / 160), clamp01((XR - x) / 120));
    const o = flowO * edge * 0.85;
    chevrons.push(<path key={k} d={`M${x - 9},${Y - 11} L${x + 3},${Y} L${x - 9},${Y + 11}`} fill="none" stroke={C.light} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" opacity={o} />);
  }
  // light pulses: one every 1.7 s, faster than the chevrons, always forward
  const pulses: ReactElement[] = [];
  const PERIOD = 1.7;
  const PSPEED = 560;
  for (let k = 0; k < 4; k += 1) {
    const age = (((t - k * PERIOD) % (PERIOD * 4)) + PERIOD * 4) % (PERIOD * 4);
    const x = XL + age * PSPEED;
    if (x > XR || x > tip) continue;
    const o = flowO * Math.min(clamp01((x - XL) / 120), clamp01((XR - x) / 160));
    pulses.push(<Photon key={k} x={x} y={Y} r={5} opacity={o} />);
  }

  // the river: faint streaks above and below the shaft, flowing forward
  const streaks: ReactElement[] = [];
  const rs = seeded(6051);
  for (let k = 0; k < 46; k += 1) {
    const lane = (rs() - 0.5) * 2; // -1..1
    const sy = Y + lane * 190;
    const sp = FLOW * (0.55 + 0.5 * rs());
    const len = 26 + rs() * 50;
    const span = XR - XL + 200;
    const x = XL - 100 + ((((rs() * span + t * sp) % span) + span) % span);
    const o = flowO * 0.22 * (1 - Math.abs(lane) * 0.7) * Math.min(clamp01((x - XL + 100) / 200), clamp01((XR + 60 - x) / 200));
    if (o <= 0.01) continue;
    streaks.push(<line key={k} x1={x - len} y1={sy} x2={x} y2={sy} stroke={C.light} strokeWidth={1.4} strokeLinecap="round" opacity={o} />);
  }

  // the droplet
  const shipO = rise(u, B.shipIn[0], B.shipIn[1]);
  const ship = shipPose(Math.max(u, B.shipIn[0]));
  // the stall: the flow presses on the nose; a tiny up-and-down shiver while it holds (never a step backwards)
  const press = Math.min(rise(u, B.push[0] + 0.025, B.push[1] - 0.04), 1 - rise(u, B.turnFwd[0] - 0.025, B.turnFwd[0] + 0.01));
  const shiver = press * 1.6 * Math.sin(t * 47);
  const noseX = ship.x - SHIP_LEN / 2 - 8; // it points left during the stall

  const beadDrift = BEAD_DRIFT * u;

  return (
    <Space t={t}>
      <Stage>
        <defs>
          <linearGradient id="ta-shaft" gradientUnits="userSpaceOnUse" x1={XL} y1={0} x2={XR} y2={0}>
            <stop offset="0" stopColor={C.light} stopOpacity={0} />
            <stop offset="0.18" stopColor={C.light} stopOpacity={0.55} />
            <stop offset="1" stopColor={C.lightHot} stopOpacity={1} />
          </linearGradient>
          <radialGradient id="ta-fog">
            <stop offset="0" stopColor="#ffc98a" stopOpacity={0.75} />
            <stop offset="0.6" stopColor="#ff9f5a" stopOpacity={0.25} />
            <stop offset="1" stopColor="#ff9f5a" stopOpacity={0} />
          </radialGradient>
          <radialGradient id="ta-disc">
            <stop offset="0" stopColor="#d9e6ff" stopOpacity={0.55} />
            <stop offset="1" stopColor="#6d8fd6" stopOpacity={0} />
          </radialGradient>
          <radialGradient id="ta-yellow">
            <stop offset="0" stopColor={C.lightHot} stopOpacity={0.95} />
            <stop offset="0.45" stopColor={C.light} stopOpacity={0.55} />
            <stop offset="1" stopColor={C.light} stopOpacity={0} />
          </radialGradient>
          <radialGradient id="ta-socket">
            <stop offset="0" stopColor={C.night} stopOpacity={0.9} />
            <stop offset="0.7" stopColor={C.night} stopOpacity={0.75} />
            <stop offset="1" stopColor={C.night} stopOpacity={0} />
          </radialGradient>
          <radialGradient id="ta-press">
            <stop offset="0" stopColor={C.lightHot} stopOpacity={0.9} />
            <stop offset="1" stopColor={C.light} stopOpacity={0} />
          </radialGradient>
        </defs>

        <g>{streaks}</g>

        {/* the shaft and the head */}
        <g filter="url(#glow)">
          <line x1={XL} y1={Y} x2={tip} y2={Y} stroke="url(#ta-shaft)" strokeWidth={4 + glow * 1.5} strokeLinecap="round" />
          <path
            d={`M${XR - 6},${Y - 34} L${XR + HEAD},${Y} L${XR - 6},${Y + 34}`}
            fill="none"
            stroke={C.lightHot}
            strokeWidth={5 + glow * 1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={headO}
          />
        </g>
        <circle cx={XR + HEAD - 10} cy={Y} r={60} fill="url(#ta-press)" opacity={headO * (0.18 + 0.22 * glow)} />

        <g>{chevrons}</g>
        <g>{pulses}</g>

        {/* the journey, as beads on the line */}
        {BEAD_X.map((bx, i) => {
          const a = B.icons[0] + (i * (B.icons[1] - B.icons[0])) / BEAD_X.length;
          const x = bx + beadDrift;
          const o = rise(u, a, a + 0.06) * clamp01((tip - (x - 30)) / 60);
          return o > 0.001 ? <Bead key={i} i={i} x={x} y={Y} t={t} o={o} /> : null;
        })}

        {/* the flow piling up on the nose while the droplet tries to go back: a warm bow, chevrons running into it */}
        {press > 0.01 ? (
          <g opacity={press}>
            <circle cx={noseX + 4} cy={ship.y} r={42} fill="url(#ta-press)" opacity={0.35} />
            <path d={`M${noseX - 4},${ship.y - 30} Q${noseX - 30},${ship.y} ${noseX - 4},${ship.y + 30}`} fill="none" stroke={C.lightHot} strokeWidth={3} strokeLinecap="round" filter="url(#glow)" opacity={0.85} />
            {[0, 1, 2, 3, 4].map((k) => {
              const ph = ((t * 2.2 + k / 5) % 1 + 1) % 1; // 0 → 1 as a chevron runs into the bow
              const cx = noseX - 150 + ph * 125;
              const cy = ship.y + (k - 2) * 9 * (1 - ph * 0.5);
              const o = Math.min(ease(ph / 0.25), 1 - ease((ph - 0.75) / 0.25));
              return <path key={k} d={`M${cx - 8},${cy - 10} L${cx + 4},${cy} L${cx - 8},${cy + 10}`} fill="none" stroke={C.light} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" opacity={o} />;
            })}
          </g>
        ) : null}

        <Ship x={ship.x} y={ship.y + shiver} h={ship.h} len={SHIP_LEN} opacity={shipO} />
      </Stage>
    </Space>
  );
};
