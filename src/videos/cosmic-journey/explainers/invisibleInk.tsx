// Explainer "invisibleInk" (CJ501): dark matter is like a drawing in invisible ink.
// A blank sheet of paper; the room goes dark; an ultraviolet torch sweeps across and, only where its beam falls, a
// web drawn in invisible ink glows violet (a Voronoi web: filaments = cell walls, knots = the corners where three cells
// meet, the film's cosmic-web look). The light floods the sheet, the paper dissolves into space, and gold dots
// (ordinary matter, galaxies) drift onto the web and gather at its knots. Last beat: five violet blocks beside one gold
// block (dark matter : ordinary matter ≈ 0.120 : 0.0224 = 5.4 : 1, Planck 2018, "about five times").
// Every layout is seeded and fixed; motion is a pure function of t. Beats (fractions of dur):
//   0.00–0.16  a blank sheet under room light;
//   0.16–0.25  the room dims, the UV torch switches on;
//   0.25–0.46  the beam sweeps left to right: the ink shows only inside it;
//   0.44–0.52  the light floods the sheet: the whole web;
//   0.50–0.60  the paper dissolves into space, the web runs on past its edges;
//   0.54–0.78  gold dots drift in, fall onto the filaments and slide to the knots;
//   0.77–1.00  one gold block, then five violet blocks, one by one; hold (the gathering continues behind).
import type { FC } from "react";
import { C, H, Space, Stage, W, clamp01, ease, lerp, rise, seeded, type ExplainerProps } from "../kit";

type P = [number, number];
const GOLD = "#f4c55e";
const PAPER = { x: 250, y: 70, w: 1420, h: 800 };
const INSET = 46;
const BOX = { x0: -280, y0: -280, x1: W + 280, y1: H + 280 };

// ---- the web: a Voronoi diagram of seeded points, by half-plane clipping ----
const SEEDS: P[] = (() => {
  const r = seeded(6151);
  const pts: P[] = [];
  for (let k = 0; pts.length < 70 && k < 40000; k += 1) {
    const x = lerp(BOX.x0 + 40, BOX.x1 - 40, r());
    const y = lerp(BOX.y0 + 40, BOX.y1 - 40, r());
    const minD = 110 + 200 * r() * r();
    if (pts.every(([a, b]) => (a - x) * (a - x) + (b - y) * (b - y) > minD * minD)) pts.push([x, y]);
  }
  return pts;
})();

function clipHalf(poly: P[], a: P, b: P): P[] {
  // keep the side of the bisector of a–b that is closer to a
  const nx = b[0] - a[0];
  const ny = b[1] - a[1];
  const c = (nx * (a[0] + b[0])) / 2 + (ny * (a[1] + b[1])) / 2;
  const side = (p: P) => nx * p[0] + ny * p[1] - c;
  const out: P[] = [];
  for (let i = 0; i < poly.length; i += 1) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const sp = side(p);
    const sq = side(q);
    if (sp <= 0) out.push(p);
    if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) {
      const k = sp / (sp - sq);
      out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]);
    }
  }
  return out;
}

type Edge = { a: number; b: number; ctrl: P; w: number; br: number };
const WEB = (() => {
  const box: P[] = [
    [BOX.x0, BOX.y0],
    [BOX.x1, BOX.y0],
    [BOX.x1, BOX.y1],
    [BOX.x0, BOX.y1],
  ];
  const verts: P[] = [];
  const vIndex = new Map<string, number>();
  const vid = (p: P) => {
    const key = `${Math.round(p[0])},${Math.round(p[1])}`;
    const hit = vIndex.get(key);
    if (hit !== undefined) return hit;
    verts.push(p);
    vIndex.set(key, verts.length - 1);
    return verts.length - 1;
  };
  const onBox = (p: P) => Math.abs(p[0] - BOX.x0) < 1 || Math.abs(p[0] - BOX.x1) < 1 || Math.abs(p[1] - BOX.y0) < 1 || Math.abs(p[1] - BOX.y1) < 1;
  const pairs = new Map<string, [number, number]>();
  SEEDS.forEach((s, i) => {
    let poly = box;
    SEEDS.forEach((o, j) => {
      if (i !== j && poly.length) poly = clipHalf(poly, s, o);
    });
    for (let k = 0; k < poly.length; k += 1) {
      const p = poly[k];
      const q = poly[(k + 1) % poly.length];
      if (onBox(p) && onBox(q)) continue;
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 3) continue;
      const a = vid(p);
      const b = vid(q);
      if (a === b) continue;
      pairs.set(a < b ? `${a}-${b}` : `${b}-${a}`, a < b ? [a, b] : [b, a]);
    }
  });
  const r = seeded(808);
  const rich = verts.map(() => 0.25 + 0.75 * r() * r());
  const edges: Edge[] = [...pairs.values()].map(([a, b]) => {
    const pa = verts[a];
    const pb = verts[b];
    const len = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
    const bend = (r() - 0.5) * 0.22 * len;
    const mx = (pa[0] + pb[0]) / 2 - ((pb[1] - pa[1]) / len) * bend;
    const my = (pa[1] + pb[1]) / 2 + ((pb[0] - pa[0]) / len) * bend;
    const br = 0.45 + 0.55 * ((rich[a] + rich[b]) / 2);
    return { a, b, ctrl: [mx, my], w: 1 + 2.6 * br * br, br: br * br };
  });
  const degree = verts.map(() => 0);
  edges.forEach((e) => {
    degree[e.a] += 1;
    degree[e.b] += 1;
  });
  const knots = verts.map((p, i) => ({ p, i, rich: rich[i] })).filter((k) => degree[k.i] >= 3 && k.p[0] > -60 && k.p[0] < W + 60 && k.p[1] > -60 && k.p[1] < H + 60);
  return { verts, edges, knots, rich };
})();

const quad = (a: P, c: P, b: P, k: number): P => [
  (1 - k) * (1 - k) * a[0] + 2 * (1 - k) * k * c[0] + k * k * b[0],
  (1 - k) * (1 - k) * a[1] + 2 * (1 - k) * k * c[1] + k * k * b[1],
];

// Fine violet dust scattered along the filaments (texture, so the web reads as stuff, not as a drawing of lines).
const DUST: [number, number, number][] = (() => {
  const r = seeded(4242);
  const out: [number, number, number][] = [];
  WEB.edges.forEach((e) => {
    const pa = WEB.verts[e.a];
    const pb = WEB.verts[e.b];
    const n = Math.round(2 + 5 * e.br);
    for (let i = 0; i < n; i += 1) {
      const q = quad(pa, e.ctrl, pb, r());
      out.push([q[0] + (r() - 0.5) * 22, q[1] + (r() - 0.5) * 22, 0.8 + 1.2 * r()]);
    }
  });
  return out;
})();

// Faint tendrils feeding the filaments from the voids (the web's finer structure).
const TENDRILS = (() => {
  const r = seeded(1717);
  const out: { d: string; o: number; w: number }[] = [];
  WEB.edges.forEach((e) => {
    const pa = WEB.verts[e.a];
    const pb = WEB.verts[e.b];
    const n = r() < 0.7 ? (r() < 0.4 ? 2 : 1) : 0;
    for (let i = 0; i < n; i += 1) {
      const k = 0.15 + 0.7 * r();
      const p = quad(pa, e.ctrl, pb, k);
      const q = quad(pa, e.ctrl, pb, k + 0.01);
      const side = r() < 0.5 ? -1 : 1;
      const ang = Math.atan2(q[1] - p[1], q[0] - p[0]) + side * (0.8 + 1.0 * r());
      const len = 40 + 90 * r();
      const end: P = [p[0] + Math.cos(ang) * len, p[1] + Math.sin(ang) * len];
      const c: P = [(p[0] + end[0]) / 2 + (r() - 0.5) * len * 0.5, (p[1] + end[1]) / 2 + (r() - 0.5) * len * 0.5];
      out.push({ d: `M${p[0].toFixed(1)},${p[1].toFixed(1)} Q${c[0].toFixed(1)},${c[1].toFixed(1)} ${end[0].toFixed(1)},${end[1].toFixed(1)}`, o: 0.22 + 0.3 * r(), w: 0.8 + 0.9 * r() });
    }
  });
  return out;
})();

// ---- gold dots: drift in, fall onto the nearest filament, slide along it to a knot ----
const DOTS = (() => {
  const r = seeded(2718);
  const inFrame = (p: P) => p[0] > 40 && p[0] < W - 40 && p[1] > 40 && p[1] < 880;
  const out: { s: P; f: P; e: P; k: number; size: number; delay: number; stay: boolean; ang: number; rad: number }[] = [];
  for (let n = 0; n < 160; n += 1) {
    const s: P = [lerp(120, W - 120, r()), lerp(90, 850, r())];
    // nearest point on any filament (sampled along each curve)
    let best = Infinity;
    let f: P = s;
    let edge = WEB.edges[0];
    let kAt = 0;
    WEB.edges.forEach((e) => {
      const pa = WEB.verts[e.a];
      const pb = WEB.verts[e.b];
      for (let i = 0; i <= 24; i += 1) {
        const q = quad(pa, e.ctrl, pb, i / 24);
        const d = (q[0] - s[0]) ** 2 + (q[1] - s[1]) ** 2;
        if (d < best) {
          best = d;
          f = q;
          edge = e;
          kAt = i / 24;
        }
      }
    });
    const pa = WEB.verts[edge.a];
    const pb = WEB.verts[edge.b];
    // slide to the nearer end that is a knot in frame; otherwise to the nearest knot of all
    let end: P | null = null;
    const aOK = WEB.knots.some((k) => k.i === edge.a) && inFrame(pa);
    const bOK = WEB.knots.some((k) => k.i === edge.b) && inFrame(pb);
    if (aOK && (kAt < 0.5 || !bOK)) end = pa;
    else if (bOK) end = pb;
    if (!end) {
      let bd = Infinity;
      WEB.knots.forEach((k) => {
        const d = (k.p[0] - f[0]) ** 2 + (k.p[1] - f[1]) ** 2;
        if (d < bd && inFrame(k.p)) {
          bd = d;
          end = k.p;
        }
      });
    }
    const target = end ?? f;
    out.push({ s, f, e: target, k: target === pa ? -1 : 1, size: 3.4 + 3.4 * r() * r(), delay: r() * 0.05, stay: r() < 0.18, ang: r() * 6.283, rad: 5 + 15 * Math.sqrt(r()) });
  }
  return out;
})();

export const InvisibleInk: FC<ExplainerProps> = ({ t, dur }) => {
  const u = clamp01(t / dur);
  const appear = rise(u, 0, 0.05);
  const dim = rise(u, 0.16, 0.24); // room lights off
  const torchOn = rise(u, 0.2, 0.25) * (1 - rise(u, 0.46, 0.53));
  const sweep = ease((u - 0.25) / 0.21);
  const flood = rise(u, 0.44, 0.52);
  const dissolve = rise(u, 0.5, 0.6);
  const blocks = rise(u, 0.76, 0.81);
  const behind = 1 - 0.62 * blocks; // the web and dots step back for the comparison

  // UV spot path: left to right with a gentle wave, over the sheet.
  const bx = lerp(PAPER.x + 60, PAPER.x + PAPER.w - 60, sweep);
  const by = PAPER.y + PAPER.h / 2 + 150 * Math.sin(sweep * Math.PI * 1.6);
  const spotR = 250 * rise(u, 0.21, 0.26);
  const lens: P = [bx - 230, lerp(78, -200, flood)];
  const ang = Math.atan2(by - lens[1], bx - lens[0]);
  const perp: P = [-Math.sin(ang), Math.cos(ang)];
  const cone = [
    [lens[0] + perp[0] * 22, lens[1] + perp[1] * 22],
    [bx + perp[0] * spotR * 0.92, by + perp[1] * spotR * 0.92],
    [bx - perp[0] * spotR * 0.92, by - perp[1] * spotR * 0.92],
    [lens[0] - perp[0] * 22, lens[1] - perp[1] * 22],
  ]
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");

  // The ink's window: the sheet, growing to the whole frame as the paper dissolves.
  const clip = {
    x: lerp(PAPER.x + INSET, -40, dissolve),
    y: lerp(PAPER.y + INSET, -40, dissolve),
    w: lerp(PAPER.w - 2 * INSET, W + 80, dissolve),
    h: lerp(PAPER.h - 2 * INSET, H + 80, dissolve),
  };
  const lit = Math.max(spotR > 1 ? 1 : 0, flood); // anything to see at all?

  // Gold dots.
  const dots = DOTS.map((d) => {
    const a = rise(u, 0.54 + d.delay, 0.59 + d.delay);
    if (a <= 0) return null;
    const k1 = ease((u - 0.57 - d.delay) / 0.09);
    const k2 = d.stay ? 0 : ease((u - 0.645 - d.delay) / 0.11);
    const drift = 14 * (1 - k1);
    let x = lerp(d.s[0] + drift * Math.cos(d.ang + t * 0.5), d.f[0], k1);
    let y = lerp(d.s[1] + drift * Math.sin(d.ang + t * 0.5), d.f[1], k1);
    const ex = d.e[0] + d.rad * Math.cos(d.ang + t * 0.25);
    const ey = d.e[1] + d.rad * Math.sin(d.ang + t * 0.25);
    x = lerp(x, ex, k2);
    y = lerp(y, ey, k2);
    return { x, y, a, size: d.size };
  }).filter((v): v is NonNullable<typeof v> => v !== null);

  // The 5 : 1 comparison: equal blocks, the gold one first, then five violet ones from the bottom up.
  const B = 86;
  const GAP = 12;
  const base = 790;
  const goldX = 960 - B - 34;
  const violetX = 960 + 34;
  const goldPop = rise(u, 0.775, 0.8);
  const violetPop = [0, 1, 2, 3, 4].map((i) => rise(u, 0.81 + i * 0.021, 0.833 + i * 0.021));

  const paperLight = 1 - dim;

  return (
    <Space t={t} drift={2} glow={dissolve > 0 ? "#151030" : "#0e1222"}>
      <Stage>
        <defs>
          <filter id="ii-glow" filterUnits="userSpaceOnUse" x={-200} y={-200} width={W + 400} height={H + 400}>
            <feGaussianBlur stdDeviation="5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="ii-soft" filterUnits="userSpaceOnUse" x={-200} y={-200} width={W + 400} height={H + 400}>
            <feGaussianBlur stdDeviation="14" />
          </filter>
          <radialGradient id="ii-spot" gradientUnits="userSpaceOnUse" cx={bx} cy={by} r={Math.max(1, spotR)}>
            <stop offset="0" stopColor="#fff" stopOpacity={1} />
            <stop offset="0.72" stopColor="#fff" stopOpacity={0.92} />
            <stop offset="1" stopColor="#fff" stopOpacity={0} />
          </radialGradient>
          <mask id="ii-beam" maskUnits="userSpaceOnUse" x={-100} y={-100} width={W + 200} height={H + 200}>
            <rect x={-100} y={-100} width={W + 200} height={H + 200} fill="#000" />
            {spotR > 1 ? <circle cx={bx} cy={by} r={spotR} fill="url(#ii-spot)" /> : null}
            <rect x={-100} y={-100} width={W + 200} height={H + 200} fill="#fff" opacity={flood} />
          </mask>
          <clipPath id="ii-sheet">
            <rect x={clip.x} y={clip.y} width={clip.w} height={clip.h} />
          </clipPath>
          <radialGradient id="ii-shade">
            <stop offset="0" stopColor="#05040b" stopOpacity={0.75} />
            <stop offset="0.6" stopColor="#05040b" stopOpacity={0.5} />
            <stop offset="1" stopColor="#05040b" stopOpacity={0} />
          </radialGradient>
          <linearGradient id="ii-paper" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f4efe3" />
            <stop offset="1" stopColor="#ddd5c3" />
          </linearGradient>
        </defs>

        {/* the sheet: lit, then in the dark, then gone */}
        <g opacity={appear * (1 - dissolve)}>
          <rect x={PAPER.x + 14} y={PAPER.y + 18} width={PAPER.w} height={PAPER.h} rx={6} fill="#000" opacity={0.45} filter="url(#ii-soft)" />
          <rect x={PAPER.x} y={PAPER.y} width={PAPER.w} height={PAPER.h} rx={4} fill="#2a2836" />
          <rect x={PAPER.x} y={PAPER.y} width={PAPER.w} height={PAPER.h} rx={4} fill="url(#ii-paper)" opacity={paperLight} />
        </g>
        {/* where the UV light falls: the paper goes deep violet (blacklight), the space behind keeps a violet haze */}
        <g mask="url(#ii-beam)">
          <rect x={PAPER.x} y={PAPER.y} width={PAPER.w} height={PAPER.h} rx={4} fill="#22164f" opacity={appear * (1 - dissolve)} />
          <rect x={0} y={0} width={W} height={H} fill="#1a1240" opacity={0.55 * dissolve * behind} />
        </g>
        {/* the beam cone and the torch */}
        {torchOn > 0 ? (
          <g opacity={torchOn}>
            <polygon points={cone} fill={C.violet} opacity={0.08} style={{ mixBlendMode: "screen" }} />
            <g transform={`translate(${lens[0]} ${lens[1]}) rotate(${(ang * 180) / Math.PI})`}>
              <rect x={-190} y={-24} width={176} height={48} rx={12} fill="#2c303c" stroke="#69718a" strokeWidth={2} />
              <rect x={-120} y={-30} width={22} height={60} rx={6} fill="#3a3f4e" />
              <rect x={-18} y={-32} width={22} height={64} rx={6} fill="#424859" stroke="#7c86a2" strokeWidth={2} />
              <g filter="url(#ii-glow)">
                <rect x={2} y={-26} width={6} height={52} rx={3} fill={C.violet} />
              </g>
            </g>
          </g>
        ) : null}
        {/* the invisible ink: drawn all along, seen only where the UV light is */}
        {lit > 0 ? (
          <g mask="url(#ii-beam)" clipPath="url(#ii-sheet)" opacity={behind}>
            <g filter="url(#ii-glow)">
              {TENDRILS.map((td, i) => (
                <path key={`t${i}`} d={td.d} fill="none" stroke={C.violet} strokeWidth={td.w} strokeLinecap="round" opacity={td.o} />
              ))}
              {WEB.edges.map((e, i) => {
                const a = WEB.verts[e.a];
                const b = WEB.verts[e.b];
                return <path key={i} d={`M${a[0].toFixed(1)},${a[1].toFixed(1)} Q${e.ctrl[0].toFixed(1)},${e.ctrl[1].toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}`} fill="none" stroke={C.violet} strokeWidth={e.w} strokeLinecap="round" opacity={0.3 + 0.7 * e.br} />;
              })}
              {WEB.knots.map((k, i) => (
                <circle key={i} cx={k.p[0]} cy={k.p[1]} r={4 + 9 * k.rich} fill={C.violet} opacity={0.9} />
              ))}
            </g>
            {WEB.knots.map((k, i) => (
              <circle key={i} cx={k.p[0]} cy={k.p[1]} r={2 + 4 * k.rich} fill="#efe6ff" opacity={0.85} />
            ))}
            {DUST.map((d, i) => (
              <circle key={`d${i}`} cx={d[0]} cy={d[1]} r={d[2]} fill={C.violet} opacity={0.55} />
            ))}
          </g>
        ) : null}
        {/* ordinary matter: gold dots that find the web and gather at its knots */}
        <g opacity={behind}>
          <g filter="url(#ii-glow)">
            {dots.map((d, i) => (
              <circle key={i} cx={d.x} cy={d.y} r={d.size} fill={GOLD} opacity={d.a} />
            ))}
          </g>
          {dots.map((d, i) => (
            <circle key={i} cx={d.x} cy={d.y} r={d.size * 0.45} fill="#fff5d8" opacity={d.a} />
          ))}
        </g>
        {/* five to one */}
        {blocks > 0 ? (
          <g>
            <ellipse cx={960} cy={base - (5 * B + 4 * GAP) / 2} rx={330} ry={400} fill="url(#ii-shade)" opacity={blocks} />
            <line x1={goldX - 50} y1={base + 14} x2={violetX + B + 50} y2={base + 14} stroke={C.line} strokeWidth={2} opacity={blocks} />
            <g filter="url(#ii-glow)">
              <Block x={goldX} y={base - B} size={B} color={GOLD} pop={goldPop} />
              {violetPop.map((pop, i) => (
                <Block key={i} x={violetX} y={base - B - i * (B + GAP)} size={B} color={C.violet} pop={pop} />
              ))}
            </g>
          </g>
        ) : null}
      </Stage>
    </Space>
  );
};

const Block: FC<{ x: number; y: number; size: number; color: string; pop: number }> = ({ x, y, size, color, pop }) => {
  if (pop <= 0) return null;
  const s = 0.6 + 0.4 * pop + 0.08 * Math.sin(Math.PI * pop);
  const cx = x + size / 2;
  const cy = y + size / 2;
  return (
    <g transform={`translate(${cx} ${cy}) scale(${s}) translate(${-cx} ${-cy})`} opacity={pop}>
      <rect x={x} y={y} width={size} height={size} rx={12} fill={color} opacity={0.32} />
      <rect x={x} y={y} width={size} height={size} rx={12} fill="none" stroke={color} strokeWidth={3} />
      <rect x={x + 10} y={y + 10} width={size - 20} height={size - 20} rx={7} fill={color} opacity={0.22} />
    </g>
  );
};
