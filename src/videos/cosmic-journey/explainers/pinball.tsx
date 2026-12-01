// Explainer "pinball" (CJ402): the early universe is a glowing fog because light keeps bouncing off loose electrons.
// A fixed field of jittering free electrons (small, cool) and nuclei (bigger, warm red: hydrogen, a few helium; one
// electron per proton, so 165 H + 15 He nuclei carry 195 electrons). Photons scatter off electrons only (Thomson
// scattering; nuclei are ~1836² times less likely to scatter light), so every walk is straight segments that turn
// sharply AT an electron and never pass through a nucleus; every photon moves at the same speed. All walks are
// pre-computed with seeded(), so the film is a pure function of t.
// Beats (fractions of dur):
//   0.00–0.22  a warm haze thins as we look closer: the field of electrons and nuclei, all jittering;
//   0.22–0.70  one photon comes in from the left and pinballs electron to electron; its tangled trail goes nowhere far;
//   0.60–1.00  photons everywhere, each on its own walk; the glow rises until the field is lost in it.
import type { FC } from "react";
import { C, H, Photon, Space, Stage, W, clamp01, lerp, rise, seeded, type ExplainerProps } from "../kit";

type P = [number, number];
const V = 420; // px per second, every photon
const HIT_R = 27; // a ray meets an electron when it passes this close
const NUC_CLEAR = 23; // a segment must clear every nucleus centre by this
const MAX_HOP = 330; // no long free flights: a ray that meets no electron within this is re-aimed
const WALK = { x0: 70, x1: 1850, y0: 70, y1: 860 }; // bounce points stay here (above the subtitle band)

type Particle = { x: number; y: number; s: number; p1: number; p2: number; f1: number; f2: number };

const FIELD = (() => {
  const r = seeded(40217);
  const pts: { x: number; y: number }[] = [];
  const place = (minD: number) => {
    for (let k = 0; k < 400; k += 1) {
      const x = -20 + r() * (W + 40);
      const y = -20 + r() * (H + 40);
      if (pts.every((q) => (q.x - x) * (q.x - x) + (q.y - y) * (q.y - y) > minD * minD)) {
        pts.push({ x, y });
        return { x, y };
      }
    }
    const x = -20 + r() * (W + 40);
    const y = -20 + r() * (H + 40);
    pts.push({ x, y });
    return { x, y };
  };
  const make = (q: { x: number; y: number }): Particle => ({ ...q, s: 0.8 + 0.4 * r(), p1: r() * 6.283, p2: r() * 6.283, f1: 2.5 + 3 * r(), f2: 2.5 + 3 * r() });
  const nuclei: (Particle & { he: boolean })[] = [];
  const electrons: Particle[] = [];
  for (let i = 0; i < 180; i += 1) nuclei.push({ ...make(place(40)), he: i < 15 });
  for (let i = 0; i < 195; i += 1) electrons.push(make(place(34)));
  return { nuclei, electrons };
})();
const ELECTRONS = FIELD.electrons;
const NUCLEI = FIELD.nuclei;

type Walk = { v: P[]; e: number[]; cum: number[] };

const segClear = (a: P, b: P) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy;
  return NUCLEI.every((n) => {
    const k = clamp01(((n.x - a[0]) * dx + (n.y - a[1]) * dy) / L2);
    const px = a[0] + dx * k - n.x;
    const py = a[1] + dy * k - n.y;
    return px * px + py * py > NUC_CLEAR * NUC_CLEAR;
  });
};

/** A photon's path: straight to the first electron its ray meets, then off in a new random direction. */
function makeWalk(seed: number, start: P, startIdx: number, firstDir: number | null, total: number): Walk {
  const r = seeded(seed);
  const v: P[] = [start];
  const e: number[] = [startIdx];
  const cum: number[] = [0];
  let cur = start;
  let curIdx = startIdx;
  let prevIdx = -1;
  let inDir: P | null = null;
  while (cum[cum.length - 1] < total) {
    let pick = -1;
    for (let attempt = 0; attempt < 80 && pick < 0; attempt += 1) {
      const th = firstDir !== null && v.length === 1 && attempt < 10 ? firstDir + (r() - 0.5) * 0.3 : r() * Math.PI * 2;
      const dx = Math.cos(th);
      const dy = Math.sin(th);
      if (inDir && inDir[0] * dx + inDir[1] * dy > 0.87) continue; // a real bounce: turn by more than ~30°
      let cand = -1;
      let best = Infinity;
      ELECTRONS.forEach((el, j) => {
        if (j === curIdx) return;
        const ex = el.x - cur[0];
        const ey = el.y - cur[1];
        const s = ex * dx + ey * dy;
        if (s < 40 || s > MAX_HOP || s >= best) return;
        if (Math.abs(ex * dy - ey * dx) < HIT_R) {
          best = s;
          cand = j;
        }
      });
      if (cand < 0 || cand === prevIdx) continue;
      const el = ELECTRONS[cand];
      if (el.x < WALK.x0 || el.x > WALK.x1 || el.y < WALK.y0 || el.y > WALK.y1) continue;
      if (!segClear(cur, [el.x, el.y])) continue;
      pick = cand;
    }
    if (pick < 0) {
      // cornered (edge of the walk area): bounce to the nearest clear electron instead, so the path never runs out
      let bd = Infinity;
      ELECTRONS.forEach((el, j) => {
        if (j === curIdx || j === prevIdx) return;
        if (el.x < WALK.x0 || el.x > WALK.x1 || el.y < WALK.y0 || el.y > WALK.y1) return;
        const d = (el.x - cur[0]) ** 2 + (el.y - cur[1]) ** 2;
        if (d < bd && d > 40 * 40 && segClear(cur, [el.x, el.y])) {
          bd = d;
          pick = j;
        }
      });
    }
    if (pick < 0) break;
    const el = ELECTRONS[pick];
    const L = Math.hypot(el.x - cur[0], el.y - cur[1]);
    inDir = [(el.x - cur[0]) / L, (el.y - cur[1]) / L];
    v.push([el.x, el.y]);
    e.push(pick);
    cum.push(cum[cum.length - 1] + L);
    prevIdx = curIdx;
    curIdx = pick;
    cur = [el.x, el.y];
  }
  return { v, e, cum };
}

const at = (w: Walk, s: number): { p: P; k: number } => {
  const last = w.cum.length - 1;
  if (s <= 0) return { p: w.v[0], k: 0 };
  if (s >= w.cum[last]) return { p: w.v[last], k: last };
  let k = 0;
  while (k < last && w.cum[k + 1] < s) k += 1;
  const f = (s - w.cum[k]) / (w.cum[k + 1] - w.cum[k]);
  return { p: [lerp(w.v[k][0], w.v[k + 1][0], f), lerp(w.v[k][1], w.v[k + 1][1], f)], k };
};
const trail = (w: Walk, s0: number, s1: number): P[] => {
  const a = at(w, Math.max(0, s0));
  const b = at(w, s1);
  const pts: P[] = [a.p];
  for (let k = a.k + 1; k <= b.k; k += 1) pts.push(w.v[k]);
  pts.push(b.p);
  return pts;
};
const poly = (pts: P[]) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

// The followed photon: in from the left edge, heading right. Take the first seeded walk whose first ~7.5 s
// (≈ 3150 px of path) stays in the left 60% of the frame, clear of the edges: it bounces a lot, gets nowhere.
const HERO = (() => {
  let fallback: Walk | null = null;
  for (let seed = 1; seed < 400; seed += 1) {
    const w = makeWalk(seed * 101, [-30, 470], -1, 0, V * 16);
    if (!fallback) fallback = w;
    const early = w.v.filter((_, k) => k > 0 && w.cum[k] < V * 7.5);
    if (early.length < 15) continue;
    if (early.every(([x, y]) => x > 230 && x < 1150 && y > 150 && y < 800)) return w;
  }
  return fallback as Walk;
})();
// The crowd: each from its own electron, each with its own phase.
const CROWD = (() => {
  const r = seeded(5150);
  return Array.from({ length: 46 }, (_, i) => {
    let idx = Math.floor(r() * ELECTRONS.length);
    for (let k = 0; k < 20; k += 1) {
      const el = ELECTRONS[idx];
      if (el.x > WALK.x0 && el.x < WALK.x1 && el.y > WALK.y0 && el.y < WALK.y1) break;
      idx = Math.floor(r() * ELECTRONS.length);
    }
    const el = ELECTRONS[idx];
    return { w: makeWalk(9000 + i * 37, [el.x, el.y], idx, null, V * 12), on: 0.6 + 0.22 * r(), phase: r() * 1.5 };
  });
})();

// Soft warm blobs for the haze.
const BLOBS = (() => {
  const r = seeded(3131);
  return Array.from({ length: 14 }, () => ({ x: r() * W, y: r() * (H - 120), rad: 260 + r() * 360, dx: (r() - 0.5) * 14, dy: (r() - 0.5) * 8, a: 0.5 + 0.5 * r() }));
})();

const HERO_START = 0.22;

export const Pinball: FC<ExplainerProps> = ({ t, dur }) => {
  const u = clamp01(t / dur);
  // Haze: thick at first ("a glowing fog"), thins as we look closer, then rises until everything glows.
  const haze = Math.max(lerp(0.85, 0.06, rise(u, 0.02, 0.22)), lerp(0.06, 1, rise(u, 0.62, 1.0)));
  const look = lerp(0.9, 1, rise(u, 0.0, 0.22)); // gentle move in
  const fieldOn = rise(u, 0.0, 0.14);
  const crowdLevel = rise(u, 0.6, 0.85);
  const fieldFade = 1 - 0.7 * rise(u, 0.7, 1.0);

  // The followed photon.
  const t0 = HERO_START * dur;
  const sHero = (t - t0) * V;
  const heroOn = t >= t0;
  const hero = at(HERO, sHero);
  const heroTrail = heroOn ? trail(HERO, 0, sHero) : [];
  const heroRecent = heroOn ? trail(HERO, sHero - V * 0.7, sHero) : [];
  // Recoil and a hit ring for each electron the followed photon has met (jitter is held still around the hit).
  const kick = new Map<number, { dx: number; dy: number; tau: number }>();
  if (heroOn) {
    for (let k = 1; k < HERO.v.length - 1; k += 1) {
      const tk = t0 + HERO.cum[k] / V;
      const tau = t - tk;
      if (tau < -0.4 || tau > 1.2) continue;
      const a = HERO.v[k - 1];
      const b = HERO.v[k];
      const c = HERO.v[k + 1];
      const la = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
      const mx = (b[0] - a[0]) / la - (c[0] - b[0]) / lc; // momentum handed to the electron: p_in − p_out
      const my = (b[1] - a[1]) / la - (c[1] - b[1]) / lc;
      const ml = Math.hypot(mx, my) || 1;
      kick.set(HERO.e[k], { dx: mx / ml, dy: my / ml, tau });
    }
  }

  const crowd = CROWD.map((c) => {
    const tOn = c.on * dur;
    if (t < tOn) return null;
    const s = (t - tOn + c.phase) * V;
    const a = rise(t, tOn, tOn + 0.6);
    return { p: at(c.w, s).p, tr: trail(c.w, s - V * 0.45, s), a };
  }).filter((v): v is NonNullable<typeof v> => v !== null);

  const cx = W / 2;
  const cy = 470;

  return (
    <Space t={t} drift={2} glow="#1a1424">
      <Stage>
        <defs>
          <filter id="pb-glow" filterUnits="userSpaceOnUse" x={-200} y={-200} width={W + 400} height={H + 400}>
            <feGaussianBlur stdDeviation="5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id="pb-blob">
            <stop offset="0" stopColor="#ffcf8a" stopOpacity={1} />
            <stop offset="0.5" stopColor="#ffb878" stopOpacity={0.45} />
            <stop offset="1" stopColor="#ffb878" stopOpacity={0} />
          </radialGradient>
        </defs>
        <g transform={`translate(${cx} ${cy}) scale(${look}) translate(${-cx} ${-cy})`}>
          {/* the field: nuclei and free electrons, jittering */}
          <g opacity={fieldOn * fieldFade}>
            {NUCLEI.map((n, i) => {
              const x = n.x + 1.2 * Math.sin(t * n.f1 * 0.5 + n.p1);
              const y = n.y + 1.2 * Math.cos(t * n.f2 * 0.5 + n.p2);
              const rr = (n.he ? 11.5 : 8.5) * n.s;
              return (
                <g key={`n${i}`}>
                  <circle cx={x} cy={y} r={rr * 1.9} fill={C.red} opacity={0.1} />
                  <circle cx={x} cy={y} r={rr} fill={n.he ? "#ff8466" : C.red} opacity={0.74} />
                  <circle cx={x - rr * 0.3} cy={y - rr * 0.3} r={rr * 0.38} fill="#ffc2b3" opacity={0.55} />
                </g>
              );
            })}
            {ELECTRONS.map((el, i) => {
              const kk = kick.get(i);
              const hold = kk ? 1 - Math.exp(-((kk.tau / 0.28) ** 2)) : 1;
              const rec = kk && kk.tau > 0 ? 16 * (kk.tau / 0.14) * Math.exp(1 - kk.tau / 0.14) : 0;
              const x = el.x + hold * 2.8 * Math.sin(t * el.f1 * 1.4 + el.p1) + (kk ? kk.dx * rec : 0);
              const y = el.y + hold * 2.8 * Math.cos(t * el.f2 * 1.4 + el.p2) + (kk ? kk.dy * rec : 0);
              const rr = 4.6 * el.s;
              const ring = kk && kk.tau > 0 && kk.tau < 0.5 ? kk.tau / 0.5 : -1;
              return (
                <g key={`e${i}`}>
                  {ring >= 0 ? <circle cx={el.x} cy={el.y} r={8 + 34 * ring} fill="none" stroke={C.ship} strokeWidth={2} opacity={0.7 * (1 - ring)} /> : null}
                  <circle cx={x} cy={y} r={rr * 2.4} fill={C.cool} opacity={0.16} />
                  <circle cx={x} cy={y} r={rr} fill={C.ship} />
                </g>
              );
            })}
          </g>
          {/* the followed photon: its whole tangled trail, the recent part brighter */}
          {heroOn ? (
            <g opacity={1 - 0.6 * crowdLevel}>
              <polyline points={poly(heroTrail)} fill="none" stroke={C.light} strokeWidth={2.6} strokeLinejoin="round" opacity={0.6} />
              <g filter="url(#pb-glow)">
                <polyline points={poly(heroRecent)} fill="none" stroke={C.light} strokeWidth={3.2} strokeLinejoin="round" strokeLinecap="round" opacity={0.95} />
              </g>
              <Photon x={hero.p[0]} y={hero.p[1]} r={9} />
            </g>
          ) : null}
          {/* photons everywhere */}
          <g filter="url(#pb-glow)">
            {crowd.map((c, i) => (
              <polyline key={i} points={poly(c.tr)} fill="none" stroke={C.light} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" opacity={0.75 * c.a} />
            ))}
          </g>
          {crowd.map((c, i) => (
            <Photon key={i} x={c.p[0]} y={c.p[1]} r={7} opacity={c.a} />
          ))}
        </g>
        {/* the glow: warm light added over everything (screen blend, so it brightens and never greys) */}
        <g opacity={haze} style={{ mixBlendMode: "screen" }}>
          <rect x={0} y={0} width={W} height={H} fill="#c98a4c" opacity={0.8} />
          {BLOBS.map((b, i) => (
            <circle key={i} cx={b.x + b.dx * t} cy={b.y + b.dy * t} r={b.rad} fill="url(#pb-blob)" opacity={0.42 * b.a} />
          ))}
        </g>
      </Stage>
    </Space>
  );
};
