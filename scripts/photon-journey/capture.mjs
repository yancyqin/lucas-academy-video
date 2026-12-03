#!/usr/bin/env node
/**
 * Film the photon-journey picture segments from the photon lab page (the scenes' own models, built from
 * inception-space-ui src/inception/world/photon/ into one HTML file, kept in the data folder with its hash).
 * Frame n of a segment is the scene's state at start + n / fps: no clock is read, so a frame never depends on
 * how long the GPU took. Each segment is its own file; build.py joins them.
 *
 *   node scripts/photon-journey/capture.mjs <stage.html> <out-dir> [segment ...]
 *   node scripts/photon-journey/capture.mjs <stage.html> <out-dir> --frames <frames.json> [segment ...]
 *
 * With --frames (v02 on), build.py's `plan` has timed the picture to the narration: frames.json lists, for every
 * segment, the scene time of each of its frames (slower where a line needs the room, never faster than real).
 *
 * Needs Playwright with the Chrome channel (borrowed from Codex's runtime, as the cosmic-journey capture did) and a
 * real GPU (the renderer line printed first must say Metal, not SwiftShader).
 */
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, renameSync } from "node:fs";
const { chromium } = createRequire("/Users/yqin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/package.json")("playwright");

const SEGMENTS_V01 = [
  // name, scene id, scene time it starts at, seconds
  ["plunge", "plunge", 0, 9],
  ["water", "water", 0, 36],
  ["split", "split", 0, 10],
  ["atom", "atom", 0, 40],
  ["dive", "dive", 0, 43.5],
  ["proton", "proton", 5.5, 24.5],   // to the scene's own end: the proton blurs back as the photons leave
];
const FPS = 30, W = 1920, H = 1080, QUALITY = 1.6;

const args = process.argv.slice(2);
const fi = args.indexOf("--frames");
const planned = fi >= 0 ? JSON.parse(readFileSync(args.splice(fi, 2)[1], "utf8")) : null;
const [stage, outDir, ...only] = args;
if (!stage || !outDir) { console.error("usage: capture.mjs <stage.html> <out-dir> [--frames frames.json] [segment ...]"); process.exit(1); }
// [name, scene, scene time of each frame]
const SEGMENTS = planned
  ? planned.segments.map(s => [s.name, s.scene, s.times])
  : SEGMENTS_V01.map(([name, scene, start, seconds]) => [name, scene, Array.from({ length: Math.round(seconds * 30) }, (_, n) => start + n / 30)]);
if (planned && planned.fps !== 30) throw new Error("frames.json is not 30 fps");
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true, channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", e => errors.push(e.message));
await page.goto(`file://${stage}?t=0&w=${W}&h=${H}&ui=0`);
await page.waitForFunction(() => window.__labReady === true, null, { timeout: 60000 });
console.log("renderer:", await page.evaluate(() => window.__lab.renderer));
for (const [name, scene, times] of SEGMENTS) {
  if (only.length && !only.includes(name)) continue;
  const out = `${outDir}/${name}.mp4`;
  const part = `${out}.part.mp4`;
  const ff = spawn("ffmpeg", ["-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "png", "-i", "-",
    "-vf", "scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
    "-c:v", "libx264", "-preset", "slow", "-crf", "12", "-r", String(FPS), part], { stdio: ["pipe", "inherit", "inherit"] });
  const total = times.length;
  const began = Date.now();
  for (let n = 0; n < total; n += 1) {
    const t = times[n];
    const b64 = await page.evaluate(([t, scene, q]) => {
      window.__lab.frame(t, scene, { scale: 1, quality: q, join: true });
      return document.getElementById("view").toDataURL("image/png").slice(22);
    }, [t, scene, QUALITY]);
    if (!ff.stdin.write(Buffer.from(b64, "base64"))) await new Promise(r => ff.stdin.once("drain", r));
  }
  ff.stdin.end();
  const code = await new Promise(r => ff.on("close", r));
  if (code !== 0) throw new Error(`ffmpeg failed on ${name}`);
  renameSync(part, out);
  console.log(`${name}: ${total} frames in ${((Date.now() - began) / 1000).toFixed(0)} s -> ${out}`);
}
if (errors.length) { console.log("page errors:", errors.join(" | ")); process.exitCode = 1; }
await browser.close();
