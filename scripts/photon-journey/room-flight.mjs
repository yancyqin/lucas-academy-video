// Film the Photon Journey museum room as a player flies it (owner 2026-12-03:
// 「就按游戏房间走一圈，等待过程可以曲线加速，就完全用房间里的资源」; then
// 「等待时间可以逛一逛游览一下，也有一些曲线加速」).
//
// The room is driven the way a visitor drives it: W/A/S/D, Space (up),
// Shift (down) as key events, and the mouse as movementX/Y on a captured
// pointer, on the museum's manual clock (`?debug&manual=1`, `stepLive`).
// Nothing is added to the picture; the only page change is the debug line
// "Manual mode: …", cleared once at the start.
//
// Every video frame advances the game by `speed` / fps seconds. The speed is
// 1 while anything is being read or happens, and rises on a smooth curve
// (a critically damped spring in video time) only while the visitor waits:
// the chamber ride, and the tours round a place.
//
// usage: node room-flight.mjs <outDir> [--preview] [--plan short] [--landscape] [--seconds N]
//   writes <outDir>/picture.mp4 (lossless-ish x264, 30 fps) and frames.jsonl
//   (per frame: video time, game time, place, speed, every word on screen).
//   --preview: no film, a JPEG every 15th frame (layout and timing checks).
//
// Needs the inception-space-ui dev server on :8099 (launch "dev-node22-8099").
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, appendFileSync } from "node:fs";

const { chromium } = createRequire("/Users/yqin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/package.json")("playwright");

const out = process.argv[2];
const preview = process.argv.includes("--preview");
const planName = (() => { const i = process.argv.indexOf("--plan"); return i > 0 ? process.argv[i + 1] : "short"; })();
const FPS = 30;
// a phone's page (360 x 640 CSS px) at 3x: the room's words read as on a phone.
// --landscape (owner 2026-12-04: 「再做一个横屏版本。一样的」): the phone turned, 640 x 360 at 3x = 1920 x 1080;
// the room sizes its words in vmin, so they come out the same size as the portrait's
const landscape = process.argv.includes("--landscape");
const VIEW = landscape ? { width: 640, height: 360, scale: 3 } : { width: 360, height: 640, scale: 3 };
// --seconds N: stop after N seconds of film (a quick look with --preview)
const stopAfter = (() => { const i = process.argv.indexOf("--seconds"); return i > 0 ? Number(process.argv[i + 1]) : Infinity; })();
mkdirSync(out, { recursive: true });
if (preview) mkdirSync(`${out}/preview`, { recursive: true });
writeFileSync(`${out}/frames.jsonl`, "");

/**
 * The flight, place by place: what the visitor does while each place's own
 * clock (`since`, game seconds from arrival) runs. `speed` is the target
 * game speed while that step lasts. The words' times are the room's
 * (PHOTON_WORDS: card 0-11.8 s, hint from 26 s); the events are the scenes'
 * (atom: a photon arrives ~7 s; quarks: hit 14.7 s, snap 27.8 s).
 */
const PLANS = {
  short: {
    doorHold: 1.0,
    // the chamber ride is ~1.4 s here: nothing to wait through
    transitSpeed: 1,
    endSeconds: 4.5,
    water: [
      { until: 12, do: "drift", duty: 0.18, speed: 1 },
      { until: 22.5, do: "orbit", radius: 7, duty: 0.6, speed: 2.2 },
      // turn to the nearer hydrogen while the hint comes up, then go
      { until: 27, do: "hold", face: "way", speed: 1 },
      { until: Infinity, do: "seek", duty: 0.45, speed: 1 },
    ],
    atom: [
      { until: 12, do: "drift", duty: 0.15, speed: 1 },
      // at real speed: the cloud pulses through its absorption here (~2 Hz),
      // and sped up 2.5x it flashed at 5 Hz across the whole picture
      { until: 17.5, do: "orbit", radius: 6, duty: 0.6, speed: 1 },
      { until: Infinity, do: "seek", duty: 0.8, speed: 1 },
    ],
    nucleus: [
      { until: 12, do: "drift", duty: 0.15, speed: 1 },
      { until: Infinity, do: "seek", duty: 0.8, speed: 1 },
    ],
    quarks: [
      { until: 12, do: "drift", duty: 0.12, speed: 1 },
      { until: 16.5, do: "hold", speed: 1 },
      // back to 1x before the hint (26 s) and the snap (27.8 s)
      { until: 22, do: "orbit", radius: 6.5, duty: 0.5, speed: 3 },
      { until: 29.5, do: "hold", speed: 1 },
      { until: Infinity, do: "seek", duty: 1, speed: 1 },
    ],
  },
  /**
   * v02 (owner 2026-12-03, after the room's rides: 「在能移动的房间 平缓的绕大圈走动一下，
   * 走走停停停下来的时候可以观察」, then 「环顾四周观察」): in each place a wide,
   * gentle circle round its subject in legs, stopping between them to look
   * round (`legs`: [radians of arc, seconds stopped]). Cards are read at 1x.
   * The rides play at 1x round each of their labels and faster between, so
   * the whole stays a Short (under 3 minutes).
   */
  short2: {
    doorHold: 0.6,
    transitSpeed: 1,
    endSeconds: 4,
    // the room's playlist, as a visitor hears it: Gymnopedie No. 3 (156.13 s) ends, Raindrop follows
    musicEnds: 156.13,
    rides: {
      plunge: { slow: 1, fast: 1 },
      split: { slow: 1, fast: 1 },
      "atom+dive": { slow: 1.3, fast: 3.6, lead: 2.6, hold: 2.9 },
      ascent: { slow: 1, fast: 2.4, lead: 1.5, hold: 2.6 },
    },
    water: [
      { until: 2, do: "drift", duty: 0.2, speed: 1 },
      { until: 22, do: "tour", radius: 9, duty: 0.4, legs: [[0.9, 4.5], [0.9, 4.5]], move: 2, stop: 1 },
      { until: 26.5, do: "hold", face: "way", speed: 1.5 },
      { until: Infinity, do: "seek", duty: 0.45, speed: 1 },
    ],
    atom: [
      // at 1x throughout: the cloud pulses as it takes the light in (sped up, it flashed)
      { until: 2.5, do: "drift", duty: 0.15, speed: 1 },
      { until: 12, do: "tour", radius: 8, duty: 0.35, legs: [[0.6, 4.5]], move: 1, stop: 1, look: 0.32 },
      { until: Infinity, do: "seek", duty: 0.8, speed: 1 },
    ],
    nucleus: [
      { until: 2, do: "drift", duty: 0.15, speed: 1 },
      { until: 13, do: "tour", radius: 10, duty: 0.4, legs: [[0.7, 4.5], [0.5, 0]], move: 1.8, stop: 1 },
      { until: Infinity, do: "seek", duty: 0.8, speed: 1 },
    ],
    quarks: [
      { until: 2, do: "drift", duty: 0.12, speed: 1 },
      { until: 10.5, do: "tour", radius: 9, duty: 0.35, legs: [[0.6, 4.5]], move: 1, stop: 1 },
      // face them for the hit (14.7 s)
      { until: 16.5, do: "hold", speed: 1 },
      { until: 26.5, do: "tour", radius: 9, duty: 0.4, legs: [[1.0, 4.5]], move: 2.5, stop: 1 },
      // the hint (26 s) and the snap (27.8 s)
      { until: 29.5, do: "hold", speed: 1 },
      { until: Infinity, do: "seek", duty: 1, speed: 1 },
    ],
  },
  /**
   * v03 (owner 2026-12-04: 「把开头结尾进门去了吧 就从进水开始 文字少的地方曲线更紧凑一点」): the film
   * starts on the plunge's first frame (its fade in from black, the music's first bar and its
   * credit) and stops where the ascent has faded out, before the corridor shows. Where nothing
   * is written the curve is tighter: the speed eases faster (omega 4.5), the water molecule is
   * left before its hint (as the atom and the nucleus already were), the nucleus right after its
   * card, the quarks' wait for the hit and their round while the string stretches run faster.
   * No speed above v02's (tours 2.5x, rides 3.6x); every card and label as before; one look
   * round at 1x in each place a visitor can fly.
   */
  short3: {
    from: "plunge",
    cutAtCorridor: true,
    doorHold: 0.3,
    transitSpeed: 1,
    endSeconds: 0,
    omega: 4.5,
    musicEnds: 156.13,
    rides: {
      plunge: { slow: 1, fast: 1 },
      split: { slow: 1, fast: 1 },
      "atom+dive": { slow: 1.3, fast: 3.6, lead: 2.2, hold: 2.9 },
      // 1.2x from its start through its label: at 4-5.1 s of the ascent a band of light sweeps the top of
      // the picture twice (luma 50 <-> 136, ~1.8 Hz at 1x); the first v03 take ran it at 3x, 5 Hz, a flicker.
      // The last 2.6 s (its fade to black, the film's end) eased back to 1.3x.
      ascent: { slow: 1.2, fast: 3, lead: 6, hold: 2.6, tail: [2.6, 1.3] },
    },
    // a passage's fade out (the visitor held still) and fade in (from black) at 1x, however fast the way there was
    snapPassages: true,
    water: [
      { until: 2, do: "drift", duty: 0.2, speed: 1 },
      // a leg and a look round under the card, one more leg, then straight into a hydrogen
      { until: 21, do: "tour", radius: 9, duty: 0.4, legs: [[0.9, 4.5], [1.0, 0]], move: 2.5, stop: 1, thenGo: true },
      { until: Infinity, do: "seek", duty: 0.45, speed: 2 },
    ],
    atom: [
      // at 1x throughout: the cloud pulses as it takes the light in (sped up, it flashed)
      { until: 2.5, do: "drift", duty: 0.15, speed: 1 },
      { until: 12, do: "tour", radius: 8, duty: 0.35, legs: [[0.6, 4.5]], move: 1, stop: 1, look: 0.32 },
      { until: Infinity, do: "seek", duty: 1, speed: 1 },
    ],
    nucleus: [
      { until: 2, do: "drift", duty: 0.15, speed: 1 },
      { until: 12, do: "tour", radius: 10, duty: 0.4, legs: [[0.7, 4.5]], move: 1.8, stop: 1 },
      { until: Infinity, do: "seek", duty: 0.9, speed: 2 },
    ],
    quarks: [
      { until: 2, do: "drift", duty: 0.12, speed: 1 },
      { until: 10.5, do: "tour", radius: 9, duty: 0.35, legs: [[0.6, 4.5]], move: 1, stop: 1 },
      // after the card, on to the hit (14.7 s) a little faster, then the hit at 1x
      { until: 13.6, do: "hold", speed: 2.5 },
      { until: 16.5, do: "hold", speed: 1 },
      // round them while the string stretches (a still camera if the leg ends first)
      { until: 25.5, do: "tour", radius: 9, duty: 0.4, legs: [[1.6, 0]], move: 2.5, stop: 2.5 },
      // the hint (26 s) and the snap (27.8 s)
      { until: 29.5, do: "hold", speed: 1 },
      { until: Infinity, do: "seek", duty: 1, speed: 1.6 },
    ],
  },
};
const plan = PLANS[planName];
if (!plan) throw new Error(`no plan ${planName}`);

const browser = await chromium.launch({
  headless: true,
  channel: "chrome",
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"],
});
const page = await browser.newPage({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: VIEW.scale });
const errors = [];
page.on("pageerror", e => errors.push(`pageerror: ${e.message}`));
page.on("console", m => { if (m.type() === "error") errors.push(`console: ${m.text().slice(0, 300)}`); });
await page.addInitScript(() => {
  // a headless tab is never hidden; the museum stops its clock in a hidden one
  Object.defineProperty(document, "hidden", { get: () => false, configurable: true });
  Object.defineProperty(document, "visibilityState", { get: () => "visible", configurable: true });
  // the visitor's mouse is captured, as after a click on the world
  Object.defineProperty(Document.prototype, "pointerLockElement", { get: () => window.__lockEl ?? null, configurable: true });
  // Menu > Controls > look sensitivity at its lowest (0.4): a mouse count is
  // then 0.00096 rad, under a pixel, so a slow turn does not step
  try { localStorage.setItem("inception.controls.v1", JSON.stringify({ lookSensitivity: 0.4, invertY: false })); } catch {}
  // The capture runs ~10x slower than the visit it films, and the music plays
  // on the wall clock: left alone, Gymnopedie No. 3 (156 s) ends a few minutes
  // into the capture and the room credits the next piece in the middle of the
  // water molecule. In the visit filmed (under two minutes) it never ends.
  // Its "ended" is kept and fired by the pilot when the film's own music track
  // reaches that piece's end (`musicEnds`, video seconds), as a visitor hears it.
  const add = HTMLMediaElement.prototype.addEventListener;
  window.__ended = [];
  HTMLMediaElement.prototype.addEventListener = function (type, fn, opts) {
    if (type === "ended") { window.__ended.push([this, fn]); return undefined; }
    return add.call(this, type, fn, opts);
  };
});
// The page's timers run on the game's clock (paused below, then advanced by
// each frame's game time): the music credit's 8 s, the chamber's caps.
await page.clock.install();
// the museum itself is waited for below; `load` can hang on a slow remote asset
await page.goto("http://localhost:8099/?world=museum&debug&manual=1&hud=0&portal=photon-journey&portalDistance=3", { waitUntil: "domcontentloaded", timeout: 120000 });
await page.waitForFunction(() => window.__museum, null, { timeout: 120000 });

await page.evaluate(async ([plan, view]) => {
  const canvases = [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height);
  window.__lockEl = canvases[0];
  document.getElementById("inception-status").textContent = "";
  const L = await import("/src/inception/world/rooms/photonJourneyLayout.js");
  const pocket = L.PHOTON_JOURNEY.pocketCenter;
  const M = window.__museum;

  // ---- the visitor's hands -------------------------------------------------
  const held = new Set();
  const key = (code, on) => {
    if (on === held.has(code)) return;
    if (on) held.add(code); else held.delete(code);
    window.dispatchEvent(new KeyboardEvent(on ? "keydown" : "keyup", { code, bubbles: true }));
  };
  const release = () => { for (const code of [...held]) key(code, false); };
  // a key held for a fraction of the frames: sigma-delta, so a duty of 0.3 is 3 frames in 10
  const acc = { f: 0, s: 0, v: 0 };
  const pwm = (ch, duty, pos, neg) => {
    const d = Math.max(-1, Math.min(1, duty));
    acc[ch] += Math.abs(d);
    let on = false;
    if (acc[ch] >= 1) { on = true; acc[ch] -= 1; }
    key(pos, on && d > 0);
    key(neg, on && d < 0);
  };
  // the mouse: whole counts of movement (0.0024 rad x the sensitivity), the remainder carried
  const RAD_PER_COUNT = 0.0024 * 0.4;
  const rem = { y: 0, p: 0 };
  const look = (dyaw, dpitch) => {
    rem.y += -dyaw / RAD_PER_COUNT;
    rem.p += -dpitch / RAD_PER_COUNT;
    const mx = Math.round(rem.y), my = Math.round(rem.p);
    rem.y -= mx; rem.p -= my;
    if (mx || my) window.dispatchEvent(new MouseEvent("mousemove", { movementX: mx, movementY: my }));
  };
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  /** Turn toward a point, smoothly, never faster than a person would. */
  const face = (p, t, dt, { gain = 2.2, rate = 1.1, pitchBias = 0 } = {}) => {
    const dx = t.x - p.x, dy = t.y - p.bodyY, dz = t.z - p.z;
    const yaw = Math.atan2(-dx, -dz);
    const pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)) * 0.6 + pitchBias, -0.35, 0.35);
    const k = 1 - Math.exp(-gain * dt);
    look(clamp(wrap(yaw - p.yaw) * k, -rate * dt, rate * dt), clamp((pitch - p.pitch) * k, -rate * dt, rate * dt));
    return Math.abs(wrap(yaw - p.yaw));
  };
  const height = (p, y) => {
    const e = y - p.bodyY;
    pwm("v", Math.abs(e) < 0.05 ? 0 : clamp(e * 1.4, -1, 1), "Space", "ShiftLeft");
  };
  /** Turn to a heading and pitch, smoothly (a person turning their head). */
  const faceYaw = (p, yaw, pitch, dt, { gain = 3.2, rate = 1.0 } = {}) => {
    const k = 1 - Math.exp(-gain * dt);
    look(clamp(wrap(yaw - p.yaw) * k, -rate * dt, rate * dt), clamp((pitch - p.pitch) * k, -rate * dt, rate * dt));
  };
  /** A stop's look round (owner: 「环顾四周观察」): settle, one way, the other, back. */
  const lookRound = (t, seconds, amount) => {
    const settle = 0.8, back = 0.7;
    if (!Number.isFinite(seconds) || seconds <= settle + back) return { yaw: 0, pitch: 0 };
    const u = clamp((t - settle) / (seconds - settle - back), 0, 1);
    return { yaw: amount * Math.sin(2 * Math.PI * u), pitch: 0.1 * Math.sin(Math.PI * u) };
  };
  // where each ride's labels begin, on the ride's own clock (u), by the probe's ride name
  const onsets = new Map();
  const rideLength = new Map();
  for (const r of Object.values(L.PHOTON_RIDE)) {
    if (!r) continue;
    const list = [];
    let offset = 0;
    for (const part of r) {
      for (const [at] of L.PHOTON_RIDE_CAPTIONS[part.scene] ?? []) if (at >= part.from && at < part.to) list.push(offset + at - part.from);
      offset += part.to - part.from;
    }
    onsets.set(r.map(part => part.scene).join("+"), list);
    rideLength.set(r.map(part => part.scene).join("+"), offset);
  }
  const placeAt = (place, v) => {
    const c = L.PHOTON_PLACE[place].center;
    return { x: pocket.x + c.x + v[0], y: pocket.y + c.y + v[1], z: pocket.z + c.z + v[2] };
  };

  // ---- the plan, step by step -----------------------------------------------
  const S = { tv: 0, speed: 1, speedV: 0, stage: "door", stageAt: 0, seen: false, start: null, p: M.probe(), rec: !plan.from, t0: plan.from ? null : 0 };
  // a tour with `thenGo` hands over to the next step once its last leg is flown
  const stepOf = (place, since) => plan[place].find(s => since < s.until && !(s.thenGo && S.tour?.step === s && S.tour.done));
  const targetSpeed = p => {
    if (S.stage === "door" || S.stage === "walk" || S.stage === "end") return 1;
    if (S.stage === "transit") return plan.transitSpeed;
    if (!p.photon) return 1;
    const ps = p.photon.passage;
    if (ps) {
      // a ride: its labels read at (near) 1x, faster between them
      const conf = ps.phase === "ride" ? plan.rides?.[ps.ride] : null;
      if (!conf) return 1;
      const u = ps.rideTime;
      const near = (onsets.get(ps.ride) ?? []).some(o => u > o - (conf.lead ?? 0) && u < o + (conf.hold ?? 0));
      if (near) return conf.slow;
      if (conf.tail && u > rideLength.get(ps.ride) - conf.tail[0]) return conf.tail[1];
      return conf.fast;
    }
    // a card is read at 1x
    if (p.photon.since < 11.8) return 1;
    const step = stepOf(p.photon.place, p.photon.since);
    if (step?.do === "tour") return S.tour?.step === step && S.tour.phase === "stop" ? step.stop : step.move;
    return step?.speed ?? 1;
  };
  const control = (p, dt) => {
    if (S.stage === "door") {
      release();
      S.start ??= { x: p.x, z: p.z, yaw: p.yaw, pitch: p.pitch };
      if (S.tv - S.stageAt >= plan.doorHold) { S.stage = "walk"; S.stageAt = S.tv; }
      return;
    }
    if (S.stage === "walk") {
      key("KeyW", true);
      if (p.transit) { release(); S.stage = "transit"; S.stageAt = S.tv; }
      return;
    }
    if (S.stage === "transit") {
      release();
      if (p.photon) { S.stage = "room"; S.stageAt = S.tv; S.seen = true; }
      return;
    }
    if (S.stage === "room" && !p.photon && p.room === "corridor") {
      // out of the light and into the corridor, under the veil's cut: the
      // visitor flicks round to the door they came out of (the opening's view)
      release();
      S.stage = "end"; S.stageAt = S.tv;
      look(wrap(S.start.yaw - p.yaw), S.start.pitch - p.pitch);
      return;
    }
    if (S.stage === "end") {
      // and steps back to where they stood before going in
      const fwd = { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) };
      const right = { x: -fwd.z, z: fwd.x };
      const d = { x: S.start.x - p.x, z: S.start.z - p.z };
      const along = d.x * fwd.x + d.z * fwd.z, side = d.x * right.x + d.z * right.z;
      pwm("f", Math.abs(along) < 0.04 ? 0 : clamp(along * 0.35, -0.35, 0.35), "KeyW", "KeyS");
      pwm("s", Math.abs(side) < 0.04 ? 0 : clamp(side * 0.35, -0.35, 0.35), "KeyD", "KeyA");
      return;
    }
    const ph = p.photon;
    if (!ph || ph.passage) { release(); return; }
    const place = ph.place;
    const step = stepOf(place, ph.since);
    const centre = placeAt(place, [0, 0, 0]);
    const arrival = L.PHOTON_PLACE[place].arrival;
    if (step.do === "drift" || step.do === "hold") {
      const ways = step.face === "way" ? L.wayCentres(place, ph.since).map(w => placeAt(place, w)) : null;
      const nearest = ways && ways.reduce((a, b) => (Math.hypot(a.x - p.x, a.z - p.z) <= Math.hypot(b.x - p.x, b.z - p.z) ? a : b));
      const t = nearest ?? { x: centre.x, y: pocket.y + arrival.y, z: centre.z };
      face(p, t, dt);
      pwm("f", step.do === "drift" ? step.duty : 0, "KeyW", "KeyS");
      pwm("s", 0, "KeyD", "KeyA");
      height(p, pocket.y + arrival.y);
      return;
    }
    if (step.do === "orbit") {
      const t = { x: centre.x, y: pocket.y + arrival.y, z: centre.z };
      face(p, t, dt);
      const dist = Math.hypot(p.x - centre.x, p.z - centre.z);
      pwm("f", clamp((dist - step.radius) * 0.5, -0.8, 0.8), "KeyW", "KeyS");
      pwm("s", step.duty, "KeyD", "KeyA");
      height(p, pocket.y + arrival.y);
      return;
    }
    if (step.do === "tour") {
      // a wide circle round the subject, in legs; between them, stop and look round
      const t = { x: centre.x, y: pocket.y + arrival.y, z: centre.z };
      const angle = Math.atan2(p.x - centre.x, p.z - centre.z);
      if (S.tour?.step !== step) S.tour = { step, leg: 0, phase: "move", at: ph.since, moved: 0, last: angle };
      const tour = S.tour;
      tour.moved += Math.abs(wrap(angle - tour.last));
      tour.last = angle;
      const dist = Math.hypot(p.x - centre.x, p.z - centre.z);
      const leg = step.legs[tour.leg];
      if (tour.phase === "move") {
        face(p, t, dt);
        pwm("f", clamp((dist - step.radius) * 0.4, -step.duty, step.duty), "KeyW", "KeyS");
        pwm("s", step.duty, "KeyD", "KeyA");
        if (!leg || tour.moved >= leg[0]) {
          tour.phase = "stop";
          tour.at = ph.since;
          if (step.thenGo && !step.legs[tour.leg + 1] && !(leg?.[1] > 0)) tour.done = true;
        }
      } else {
        const dx = t.x - p.x, dz = t.z - p.z;
        const toward = Math.atan2(-dx, -dz);
        const pitch = clamp(Math.atan2(t.y - p.bodyY, Math.hypot(dx, dz)) * 0.6, -0.35, 0.35);
        const seconds = leg ? leg[1] : Infinity;
        const round = lookRound(ph.since - tour.at, seconds, step.look ?? 0.42);
        faceYaw(p, toward + round.yaw, pitch + round.pitch, dt);
        pwm("f", 0, "KeyW", "KeyS");
        pwm("s", 0, "KeyD", "KeyA");
        if (leg && ph.since - tour.at >= seconds && step.legs[tour.leg + 1]) {
          tour.leg += 1;
          tour.phase = "move";
          tour.moved = 0;
          tour.at = ph.since;
        }
      }
      height(p, pocket.y + arrival.y);
      return;
    }
    if (step.do === "seek") {
      const ways = L.wayCentres(place, ph.since).map(w => placeAt(place, w));
      const body = { x: p.x, y: p.bodyY, z: p.z };
      const way = ways.reduce((a, b) => (Math.hypot(a.x - body.x, a.y - body.y, a.z - body.z) <= Math.hypot(b.x - body.x, b.y - body.y, b.z - body.z) ? a : b));
      // a turn as quick on the film as at 1x, however fast the game runs (a seek may start facing away)
      const k = Math.max(1, S.speed);
      const off = face(p, way, dt, { gain: 3 / k, rate: 1.4 / k });
      // thrust once roughly facing it, so the light does not skid past
      pwm("f", off < 0.6 ? step.duty : 0.1, "KeyW", "KeyS");
      pwm("s", 0, "KeyD", "KeyA");
      height(p, way.y);
    }
  };

  // The museum caps the 3D at 2 device pixels per CSS pixel (QUALITY_PRESETS
  // maxPixelRatio): on this 3x page it would draw 720 x 1280 and be scaled up.
  // Drawn at the film's own 1080 x 1920 instead (the words were already).
  const native = () => {
    const c = window.__lockEl;
    if (c.width !== view.width * view.scale || c.height !== view.height * view.scale) M.world.resize(view.width, view.height, view.scale);
  };
  native();

  window.__pilot = {
    /** One video frame: the game speed eases toward its target, then the game steps. */
    frame(videoDt) {
      native();
      const omega = plan.omega ?? 3.2;
      const phase = S.p.photon?.passage?.phase ?? null;
      if (plan.snapPassages && phase !== S.lastPhase && (phase === "out" || phase === "in")) {
        S.speed = 1;
        S.speedV = 0;
      }
      S.lastPhase = phase;
      const target = targetSpeed(S.p);
      const a = omega * omega * (target - S.speed) - 2 * omega * S.speedV;
      S.speedV += a * videoDt;
      S.speed = Math.max(1, S.speed + S.speedV * videoDt);
      if (S.speed === 1 && S.speedV < 0) S.speedV = 0;
      const gameMs = S.speed * videoDt * 1000;
      const n = Math.max(1, Math.ceil(gameMs / 16.7 - 1e-6));
      for (let i = 0; i < n; i += 1) {
        control(S.p, gameMs / n / 1000);
        S.p = M.stepLive(gameMs / n, 1);
      }
      // out into the corridor on this frame's last step: the flick round to
      // the door belongs to the same frame (1 ms), so no frame faces away
      if (S.stage === "room" && !S.p.photon && S.p.room === "corridor") {
        control(S.p, 0.001);
        S.p = M.stepLive(1, 1);
      }
      // entering or leaving a room sets the museum's own size again: redraw this frame at the film's
      const c = window.__lockEl;
      if (c.width !== view.width * view.scale) {
        native();
        S.p = M.stepLive(1, 1);
      }
      S.tv += videoDt;
      // the film starts on its first ride's first frame (`from`), and stops before the corridor shows (`cutAtCorridor`)
      if (!S.rec && plan.from && S.p.photon?.passage?.phase === "ride" && S.p.photon.passage.ride === plan.from) {
        S.rec = true;
        S.t0 = S.tv - videoDt;
      }
      const cut = Boolean(plan.cutAtCorridor && S.rec && S.stage === "end");
      if (cut) S.rec = false;
      const vt = S.t0 === null ? 0 : S.tv - S.t0;
      // the film's music reaches the end of a piece: the room's own player is told, and moves on
      if (plan.musicEnds && S.rec && !S.musicEnded && vt >= plan.musicEnds) {
        S.musicEnded = true;
        // (the capture is slower than real time, so on the wall clock the piece may already have stopped)
        for (const [el, fn] of window.__ended) if ((!el.paused || el.ended) && el.duration > 60) fn.call(el, new Event("ended"));
      }
      // every word on the screen, as drawn
      const card = document.querySelector(".photon-card");
      const shown = el => el && getComputedStyle(el).display !== "none";
      const words = card ? [...card.children].filter(shown).map(el => el.textContent) : [];
      const status = document.getElementById("inception-status");
      const caption = document.querySelector(".photon-caption");
      const p = S.p;
      return {
        recording: S.rec,
        tv: Math.round(vt * 1000) / 1000,
        gameMs,
        canvas: `${window.__lockEl.width}x${window.__lockEl.height}`,
        ws: p.worldSeconds,
        stage: S.stage,
        speed: Math.round(S.speed * 1000) / 1000,
        room: p.room,
        transit: p.transit,
        place: p.photon?.place ?? null,
        since: p.photon?.since ?? null,
        passage: p.photon?.passage?.to ?? null,
        phase: p.photon?.passage?.phase ?? null,
        ride: p.photon?.passage?.ride ?? null,
        rideTime: p.photon?.passage?.rideTime ?? null,
        tour: S.tour && p.photon && !p.photon.passage ? `${S.tour.leg}:${S.tour.phase}` : null,
        caption: caption && Number(caption.style.opacity || 0) > 0 ? { text: caption.textContent, op: Math.round(Number(caption.style.opacity) * 1000) / 1000 } : null,
        music: p.galleryMusic ? { id: p.galleryMusic.id, paused: p.galleryMusic.paused } : null,
        card: card ? Math.round(Number(card.style.opacity || 0) * 1000) / 1000 : 0,
        words,
        status: status && getComputedStyle(status).display !== "none" ? status.textContent : "",
        pos: [p.x, p.bodyY, p.z].map(v => Math.round(v * 100) / 100),
        yaw: p.yaw,
        pitch: p.pitch,
        done: cut || (S.stage === "end" && S.tv - S.stageAt >= plan.endSeconds),
        failure: p.frameFailure ?? null,
      };
    },
  };
}, [plan, VIEW]);

// let the corridor settle (textures, the door) before the first frame
for (let i = 0; i < 6; i += 1) {
  await page.evaluate(() => window.__museum.stepLive(16.7, 1));
  await page.waitForTimeout(400);
}
await page.clock.pauseAt(await page.evaluate(() => Date.now() + 50));
let clockDebt = 0;

let ffmpeg = null;
if (!preview) {
  ffmpeg = spawn("ffmpeg", [
    "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "png", "-i", "-",
    "-c:v", "libx264", "-preset", "slow", "-crf", "12", "-pix_fmt", "yuv420p", "-color_range", "tv",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", `${out}/picture.mp4`,
  ], { stdio: ["pipe", "inherit", "inherit"] });
}
const write = buf => new Promise(resolve => (ffmpeg.stdin.write(buf) ? resolve() : ffmpeg.stdin.once("drain", resolve)));

const started = Date.now();
let frame = 0;
for (let step = 0; step < FPS * 300 && frame < FPS * 240; step += 1) {
  const rec = await page.evaluate(dt => window.__pilot.frame(dt), 1 / FPS);
  clockDebt += rec.gameMs;
  const ms = Math.floor(clockDebt);
  if (ms > 0) { await page.clock.runFor(ms); clockDebt -= ms; }
  // before the film's first frame (the door, the chamber) and after its last: played, not filmed
  if (!rec.recording) {
    if (rec.done) break;
    continue;
  }
  rec.frame = frame;
  frame += 1;
  appendFileSync(`${out}/frames.jsonl`, `${JSON.stringify(rec)}\n`);
  if (rec.failure) { console.error("frame failure", rec.failure); break; }
  if (preview) {
    if (frame % 15 === 0) await page.screenshot({ path: `${out}/preview/${String(frame).padStart(5, "0")}.jpg`, type: "jpeg", quality: 70 });
  } else {
    await write(await page.screenshot({ type: "png" }));
  }
  if (frame % 150 === 0) console.log(`frame ${frame} tv ${rec.tv} ${rec.stage} ${rec.place ?? rec.room} since ${rec.since} speed ${rec.speed} (${Math.round((Date.now() - started) / 1000)} s)`);
  if (rec.done || frame >= stopAfter * FPS) break;
}
if (ffmpeg) {
  ffmpeg.stdin.end();
  await new Promise(resolve => ffmpeg.on("close", resolve));
}
console.log("errors:", errors.length ? errors.join("\n") : "none");
await browser.close();
