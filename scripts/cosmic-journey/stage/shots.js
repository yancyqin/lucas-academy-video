/**
 * The film's shader shots (COSMIC-JOURNEY.md, "Shots"). Each shot is a pure function of time: at(t) → the style to
 * draw, its ride state ({ time, phi, tbg, progress, galaxy, … }), the camera ({ yaw, pitch, fov, dist }) and the ship
 * ({ alpha, mode }). `seconds` is a parameter, not the script's slot: the edit trims, and the narration will move
 * the slots, so every shot carries a tail handle and is re-captured when its length changes.
 *
 * Numbers the narration states are pinned here and in COSMIC-JOURNEY.md ("Numbers"):
 *   0.99 c            φ = atanh 0.99, γ = 7.09 ("one hour on the ship is about seven hours back home")
 *   1 h · 10⁹ years   γ = 10⁹ × 8766 h = 8.8 × 10¹² ("ten trillion times"), φ = acosh γ = 30.5
 *   photon fog        hotter than the Sun's surface (5772 K) at first: 6500 K → 3300 K
 *   last light        the vendored epoch: ~3,000 K while it clears, then cools to ~600 K (invisible)
 *   cosmic dawn       z ≈ 25 (~130 million years): background 2.725 × 26 K
 *   today             background 2.725 K
 *   warp              v > c (1.8 c) for the black sky behind
 */
import { CHASE, SHIP_LENGTH, cameraMove } from "./ship.js";
import { HOOK } from "./hookPlan.js";
import {
  cosmicDawn, cosmicWeb, fabric, full, home, islandOutside, lastLight, photonFog, seeds, starbow, starless, warp,
} from "./filmStyles.js";
import { todayUniverse } from "./todayUniverse.js";
import { TOUR } from "./tourPlan.js";

export const FPS = 30;
export const PHI_099 = Math.atanh(0.99);
export const PHI_JUMP = Math.acosh(1e9 * 8766);
const TODAY_K = 2.725;

const clamp01 = x => Math.min(1, Math.max(0, x));
const ease = x => { const k = clamp01(x); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;

/**
 * Chase the ship, then the owner-approved push-in (ship.js cameraMove: a 2.5 s hold inside it, then 6.5 s of push
 * and turn), arriving in first person. `moveAt` is when cameraMove's clock starts; before it the chase drifts on the
 * same curve, so the move begins without a seam. `near` < 1 holds the chase closer (the same move, its distance
 * scaled); the hull's fade is cameraMove's own rule applied to the scaled distance.
 */
function chaseToFirst(t, moveAt, { near = 0.7 } = {}) {
  const m = cameraMove(t - moveAt);
  const dist = m.dist * near;
  const alpha = Math.min(1, Math.max(0, (dist - SHIP_LENGTH * 0.3) / (SHIP_LENGTH * 0.9)));
  return { cam: { yaw: m.yaw, pitch: m.pitch, fov: m.fov, dist }, ship: { alpha, mode: 0 } };
}
/** First person: the chamber's view, looking along the flight (−Z). */
const first = (fov = 72, yaw = 0, pitch = 0) => ({ cam: { yaw, pitch, fov, dist: 0 }, ship: { alpha: 0, mode: 0 } });
const NEVER = 1e9;
const HOOK_GAIN = 6;     // the sailing sky's exposure lift
const HOOK_YAW0 = 1.75;   // the opening's first view: from the ship's side, about 100° round from straight behind

/** Film time → the tour's own clock: piecewise linear through TOUR.anchors ([film s, ride s]), straight on past the ends. */
function tourClock(t) {
  const a = TOUR.anchors;
  let i = 0;
  while (i < a.length - 2 && t > a[i + 1][0]) i += 1;
  const [t0, r0] = a[i], [t1, r1] = a[i + 1];
  return r0 + ((t - t0) * (r1 - r0)) / (t1 - t0);
}

export const SHOTS = {
  /**
   * The opening (owner 2026-11-30: "一开始先来一些飞船在宇宙中航行，不要上来就0.99c，逐渐加速到0.99c"): the mirror
   * droplet sails at 0.05 c while the camera circles round to the chase; from HOOK.accelFrom (the line "…slowly
   * speeding up…") the rapidity eases up to 0.99 c by HOOK.accelTo, the stars crowding ahead and turning blue; from
   * HOOK.pushAt the push-in to first person. The lens stays at the chase's 50° throughout: a widening lens would
   * shrink the sky on screen, which reads as flying away (owner's v1 note). HOOK is written from the takes by
   * build_timeline.py.
   */
  hook: {
    seconds: HOOK.seconds + 3,
    about: `sail at 0.05 c (orbit to the chase until ${HOOK.orbitUntil} s), speed up ${HOOK.accelFrom}–${HOOK.accelTo} s to 0.99 c, push-in from ${HOOK.pushAt} s, lens 50°`,
    at: t => {
      const cruise = Math.atanh(0.05);
      const phi = lerp(cruise, PHI_099, ease((t - HOOK.accelFrom) / (HOOK.accelTo - HOOK.accelFrom)));
      const m = chaseToFirst(t, HOOK.pushAt);
      m.cam.yaw += (HOOK_YAW0 - CHASE.yaw) * (1 - ease(t / HOOK.orbitUntil));
      m.cam.fov = CHASE.fov;
      // at rest the real sky is faint (the style's own exposure); the eye is opened up while the ship sails and comes
      // back to the style's exposure as the speed-up beams the starlight forward (as the jump opens it at the end)
      const gain = lerp(HOOK_GAIN, 1, ease((t - HOOK.accelFrom) / (0.6 * (HOOK.accelTo - HOOK.accelFrom))));
      return { style: starbow, state: { time: t, phi, tbg: TODAY_K }, ...m, gain, note: `beta ${Math.tanh(phi).toFixed(4)}` };
    },
  },

  /** 0:30–0:40 — back to the droplet; the whole sky is one point ahead (γ ≈ 1000, the boosted background). */
  tease: {
    seconds: 13,
    about: "starbow γ≈1000 (φ 7.6): one point ahead; chase, no push",
    at: t => ({ style: starbow, state: { time: t, phi: 7.6, tbg: TODAY_K }, ...chaseToFirst(t, NEVER) }),
  },

  /** 2:30–3:10 — first person, 0 → 0.99 c: stars slide forward and bunch up, blue ahead, red and gone behind. */
  ramp: {
    seconds: 44,
    about: "starbow first person, β 0 → 0.99 over 2–34 s (eased), hold; fov 85",
    at: t => {
      const beta = 0.99 * ease((t - 2) / 32);
      return { style: starbow, state: { time: t, phi: Math.atanh(beta), tbg: TODAY_K }, ...first(85), note: `beta ${beta.toFixed(4)}` };
    },
  },

  /** 3:20–3:50 — the time jump: φ 2.65 → 30.5; stars dim, a dark-red glow ahead becomes a blinding point; the mirror
   * hull keeps only a thin bright edge. Chase, no push; the edit fades it out on the silhouette. */
  jump: {
    seconds: 46,            // v6: cj302-1 also says the eras ahead are simulations (the science review)
    about: "starbow chase: φ 2.65 → 4.5 (2–5 s, stars dim), → 8 (5–10 s, red glow → blinding point), → 30.5 (10–13 s), hold; exposure opens ×10 over 13–18 s",
    at: t => {
      const phi = t < 5 ? lerp(PHI_099, 4.5, ease((t - 2) / 3))
        : t < 10 ? lerp(4.5, 8, ease((t - 5) / 5))
        : lerp(8, PHI_JUMP, ease((t - 10) / 3));
      // once the stars are gone the camera opens up to the only light left (the point), as an eye would
      const gain = lerp(1, 10, ease((t - 13) / 5));
      return { style: starbow, state: { time: t, phi, tbg: TODAY_K }, ...chaseToFirst(t, NEVER), gain };
    },
  },

  /** 3:50–4:10 — quantum seeds: jittering ripples, then inflation stretches them until they freeze. */
  seeds: {
    seconds: 24,
    about: "seeds: jitter 0–7.5 s, stretch s 0 → 10 at 1.4/s (7.5–14.6 s), frozen after",
    at: t => ({ style: seeds, state: { time: t, phi: 0, tbg: 0, t0: 7.5, rate: 1.4, sMax: 10 }, ...first(72) }),
  },

  /** 4:25–5:15 — the photon fog: chase (the hull glows warm white), push to first person; sound shells ring out. */
  fog: {
    seconds: 53,
    about: "photon fog full-res, 0.3 c, T 6500 → 3300 K (the temperature last light starts at); chase 0–18 s, push 18–27 s",
    at: t => {
      const T = lerp(6500, 3300, clamp01(t / 50));
      return { style: full(photonFog), state: { time: t, phi: Math.atanh(0.3), tbg: T }, ...chaseToFirst(t, 18) };
    },
  },

  /** 5:15–5:50 — last light: the fog lifts at ~3,000 K, a mottled shell remains, reddens and goes dark. */
  lastlight: {
    seconds: 43,
    about: "last light full-res, first person, progress 0 → 1 over 2–34 s",
    at: t => {
      const progress = clamp01((t - 2) / 32);
      return { style: full(lastLight), state: { time: t, phi: Math.atanh(0.3), tbg: 3300, progress }, ...first(72) };
    },
  },

  /** 5:50–6:05 — the dark ages: no stars, a background too cool to see; the mirror ship vanishes into the dark.
   * "Time to fast-forward": the ship speeds up and the background squeezes into one point ahead. */
  darkages: {
    seconds: 18,
    about: "starless chase, background 300 K (z≈110); φ 0.3 → 8 over 9–15 s",
    at: t => {
      const phi = lerp(Math.atanh(0.3), 8, ease((t - 9) / 6));
      return { style: starless, state: { time: t, phi, tbg: 300 }, ...chaseToFirst(t, NEVER) };
    },
  },

  /** 6:05–6:30 — cosmic dawn: blue-white giants light up, pink bubbles grow and merge, supernova flashes. */
  dawn: {
    seconds: 34,
    about: "cosmic dawn full-res, z≈25; chase 0–6 s, push 6–15 s, first person after",
    at: t => ({ style: full(cosmicDawn), state: { time: t + 3, phi: Math.atanh(0.3), tbg: TODAY_K * 26 }, ...chaseToFirst(t, 6) }),
  },

  /** 6:45–7:30 — the cosmic web: along a glowing filament, galaxies like beads, toward a bright knot. */
  web: {
    seconds: 48,
    about: "cosmic web full-res, 0.5 c; chase 0–15 s, push 15–24 s, first person after",
    at: t => ({ style: full(cosmicWeb), state: { time: t, phi: Math.atanh(0.5), tbg: TODAY_K * 3 }, ...chaseToFirst(t, 15) }),
  },

  /** 7:30–7:40 — fast-forward to today: the sky squeezes to a point, then the ship slows and today's sky returns. */
  today: {
    seconds: 13,
    about: "starbow first person: φ 2 → 8 (0–2.5 s), 8 → 0 (3–6.5 s); background 2.725·3 → 2.725 K (0.5–6 s)",
    at: t => {
      const up = ease(t / 2.5), down = ease((t - 3) / 3.5);
      const phi = lerp(lerp(2, 8, up), 0, down);
      const tbg = lerp(TODAY_K * 3, TODAY_K, ease((t - 0.5) / 5.5));
      return { style: starbow, state: { time: t, phi, tbg }, ...first(80) };
    },
  },

  /**
   * After "to today" — today's universe, a pretend tour home (owner 2026-11-30: 「加一段…现在的宇宙，星系团，银河系，
   * 太阳系航行的感觉，要漂亮，速度快一些」): the Virgo Cluster, the Local Group, the Milky Way, down to the Sun, past Saturn,
   * to Earth and the Moon (todayUniverse.js). The mirror droplet is chased through the cluster, then the push-in, first
   * person after. TOUR (tourPlan.js, written from the takes) maps film time to the ride's own clock.
   */
  tour: {
    seconds: TOUR.seconds,
    about: "today-universe T1: chase in the cluster, push-in from TOUR.pushAt, first person after; ride clock from TOUR.anchors",
    at: t => {
      const tau = tourClock(t);
      const m = chaseToFirst(t, TOUR.pushAt);
      m.cam.fov *= Math.pow(44 / 72, ease((tau - 40) / 8));      // narrowing onto Earth reads as coming closer
      const aim = { yaw: m.cam.yaw, pitch: m.cam.pitch };    // the chase camera, not the ship, faces each subject
      const aimOffset = [0.2 * m.ship.alpha, 0.13 * m.ship.alpha]; // …above and right of the ship while it is in view
      return { style: full(todayUniverse), state: { time: t, phi: 0, tbg: 0, tour: tau, aim, aimOffset }, ...m, note: `tour ${tau.toFixed(2)}` };
    },
  },

  /** 8:00–8:50 — the wormhole: chase toward the crystal ball with its Einstein ring, push to first person, cross;
   * the skies trade places and our own galaxy is ahead, and we keep flying toward it.
   * Owner 2026-12-01 on v7 (10:50): 「镜头停下来了，应该继续往前走啊」. Two stalls: the far half began from rest (ease), so the
   * ship braked to a stop in the throat; and past ~36 s the far sky (the Milky Way, drawn at infinity) stops changing
   * however far the ship goes. Now the far half leaves the throat at the near half's speed and slows gently, and from
   * 31 s the view keeps closing in on the galaxy (a slow push in, as the fabric shot's creep) to the cut. */
  wormhole: {
    seconds: 54,
    about: "wormhole (far side = Milky Way); progress 0 → 0.5 at 30 s, then on at the same speed, easing toward 1; " +
      "chase 0–14 s, push 14–23 s; push in on the galaxy from 31 s (×1.9 by 50 s)",
    at: t => {
      const v0 = (0.5 * 1.6) / 30;                                         // the near half's speed at the throat
      const progress = t < 30 ? 0.5 * Math.pow(clamp01(t / 30), 1.6) : 0.5 + 0.5 * (1 - Math.exp((-(t - 30) * v0) / 0.5));
      const m = chaseToFirst(t, 14);
      // ∫ ease((s − 31)/5) ds from 31 s: the push builds over 5 s, then closes in 4% a second
      const u = clamp01((t - 31) / 5);
      const pushed = t <= 31 ? 0 : t < 36 ? 5 * (u ** 3 - u ** 4 / 2) : 2.5 + (t - 36);
      const half = (m.cam.fov * Math.PI) / 360;
      const fov = (Math.atan(Math.tan(half) / Math.exp(0.04 * pushed)) * 360) / Math.PI;
      return { style: home, state: { time: t, phi: 0, tbg: TODAY_K, progress }, ...m, cam: { ...m.cam, fov } };
    },
  },

  /** 9:05–9:30 — the warp bubble, first person: ahead turns blue and bright; past light speed the sky behind goes black. */
  warp: {
    seconds: 28,
    about: "warp first person: v 0.4 → 1.8 c over 1–12 s; look round to 150° over 13–23 s",
    at: t => {
      const v = lerp(0.4, 1.8, ease((t - 1) / 11));
      const yaw = lerp(0, 2.6, ease((t - 13) / 10));
      return { style: warp, state: { time: t, phi: v, tbg: TODAY_K }, ...first(80, yaw), note: `v ${v.toFixed(2)}` };
    },
  },

  /** 9:40–10:25 — the island universe: one big yellow elliptical galaxy in an empty sky; a long quiet hold. */
  island: {
    seconds: 48,
    about: "E5 from outside (0.4 units from the centre, gain 2.2), chase, slow drift",
    at: t => ({ style: islandOutside, state: { time: t, phi: 0, tbg: 0, obs: 0.4, gain: 2.2 }, ...chaseToFirst(t, NEVER) }),
  },

  /** 10:25–10:50 — smaller than an atom: the entanglement web (Q3), pushing in. */
  fabric: {
    seconds: 56,            // runs on under the owner's closing line (CJ703)
    about: "Q3 first person, fov 100° → 14° (exponential push)",
    at: t => {
      // after the 26-s push the zoom keeps creeping in (the line runs on past it in v2; a frozen hold read as a stall)
      const fov = 100 * Math.pow(14 / 100, ease(t / 26)) * Math.exp(-0.025 * Math.max(0, t - 24));
      return { style: fabric, state: { time: t, phi: 0, tbg: 0 }, ...first(fov, 0.3 * ease(t / 26) + 0.004 * Math.max(0, t - 24), -0.1) };
    },
  },
};

export { CHASE };
