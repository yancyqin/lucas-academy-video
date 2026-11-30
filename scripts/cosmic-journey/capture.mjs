// Records the cosmic-journey film's shader shots (COSMIC-JOURNEY.md) frame by frame in headless Chrome.
//
//   node scripts/cosmic-journey/capture.mjs <shot ...|all> [--ss 2] [--from 0] [--to N]
//   node scripts/cosmic-journey/capture.mjs --stills <shot> <t> [<t> ...] [--ss 2]
//   node scripts/cosmic-journey/capture.mjs --sheet [shot ...] [--at 0.15,0.5,0.85]   (ss 1; one row per shot)
//
// The stage (scripts/cosmic-journey/stage/) is served from here with caching off, on a free port, so an edit is
// always what renders. Chrome runs headless with its GPU (ANGLE Metal on Apple silicon). Every frame is a pure
// function of its number; the page reads its pixels back and POSTs them here, and they go straight into ffmpeg as raw
// RGBA (no PNG/JPEG step), so each take is exactly frames × 1/30 s:
//
//   public/cosmic-journey/footage/<shot>.mp4    x264, CRF 12, yuv420p, 1920×1080, 30 fps
//   public/cosmic-journey/footage/<shot>.json   per-frame log: style, φ, γ, T, progress, camera, ship alpha, readout
//   public/cosmic-journey/stills/<shot>-<t>.png (--stills)

import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(import.meta.url), "../../..");
const STAGE = join(ROOT, "scripts/cosmic-journey/stage");
const PUB = join(ROOT, "public/cosmic-journey");
const PLAYWRIGHT = process.env.PLAYWRIGHT_DIR
  ? join(process.env.PLAYWRIGHT_DIR, "package.json")
  : "/Users/yqin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/package.json";
const { chromium } = createRequire(PLAYWRIGHT)("playwright");

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const VALUED = new Set(["--ss", "--from", "--to", "--near", "--at", "--obs", "--gain"]);
const positional = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && VALUED.has(args[i - 1])));
const SS = Number(flag("ss", "2"));
const STILLS = args.includes("--stills");
const SHEET = args.includes("--sheet");

if (!existsSync(PUB)) throw new Error(`${PUB} is missing: link it to the media folder (COSMIC-JOURNEY.md, "Media")`);
mkdirSync(join(PUB, "footage"), { recursive: true });
mkdirSync(join(PUB, "stills"), { recursive: true });

// ---------- the stage server ----------
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json" };
let sink = null; // { stdin, frames } of the take being recorded
const server = createServer((req, res) => {
  if (req.method === "POST" && req.url === "/frame") {
    const chunks = [];
    req.on("data", c => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      if (!sink || body.length !== 1920 * 1080 * 4) {
        res.writeHead(409).end("no take or wrong size");
        return;
      }
      sink.frames += 1;
      const ok = sink.stdin.write(body);
      const done = () => res.writeHead(204).end();
      if (ok) done();
      else sink.stdin.once("drain", done);
    });
    return;
  }
  const path = normalize(join(STAGE, decodeURIComponent(req.url.split("?")[0]) === "/" ? "index.html" : decodeURIComponent(req.url.split("?")[0])));
  if (!path.startsWith(STAGE) || !existsSync(path) || !statSync(path).isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { "Content-Type": MIME[extname(path)] ?? "application/octet-stream", "Cache-Control": "no-store" });
  res.end(readFileSync(path));
});
await new Promise(ok => server.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${server.address().port}/`;

// ---------- the browser ----------
const browser = await chromium.launch({ headless: true, channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on("console", m => { if (m.type() === "error" || m.type() === "warning") console.log(`[page ${m.type()}] ${m.text()}`); });
page.on("pageerror", e => console.log(`[page error] ${e.message}`));
await page.addInitScript(() => {
  Object.defineProperty(document, "hidden", { get: () => false, configurable: true });
  Object.defineProperty(document, "visibilityState", { get: () => "visible", configurable: true });
});
await page.goto(BASE);
await page.waitForFunction(() => document.title === "ready" || document.title.startsWith("error"), null, { timeout: 60000 });
const renderer = await page.evaluate(() => {
  const gl = document.createElement("canvas").getContext("webgl2");
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unknown";
});
console.log(`renderer: ${renderer}`);
if (/swiftshader|llvmpipe|software/i.test(renderer)) throw new Error("Chrome fell back to a software renderer");

async function stills(id, times) {
  if (flag("near", null)) await page.evaluate(v => { globalThis.__near = v; }, Number(flag("near", "1")));
  for (const t of times) {
    const url = await page.evaluate(([id, t, ss]) => window.__film.still(id, t, ss), [id, Number(t), SS]);
    const file = join(PUB, "stills", `${id}-${String(t).replace(".", "_")}.png`);
    writeFileSync(file, Buffer.from(url.split(",")[1], "base64"));
    console.log(file);
  }
}

async function take(id) {
  const info = await page.evaluate(id => window.__film.info(id), id);
  const from = Number(flag("from", "0"));
  const to = Number(flag("to", String(info.frames)));
  const out = join(PUB, "footage", `${id}.mp4`);
  const ffmpeg = spawn("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", "1920x1080", "-framerate", "30",
    "-i", "-", "-vf", "vflip", "-c:v", "libx264", "-crf", "12", "-preset", "slow", "-pix_fmt", "yuv420p", "-g", "30",
    "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", out], { stdio: ["pipe", "inherit", "inherit"] });
  const exited = new Promise((ok, fail) => ffmpeg.on("exit", code => (code === 0 ? ok() : fail(new Error(`ffmpeg ${code}`)))));
  sink = { stdin: ffmpeg.stdin, frames: 0 };
  const t0 = Date.now();
  const log = await page.evaluate(([id, from, to, ss]) => window.__film.capture(id, { from, to, ss }), [id, from, to, SS]);
  const frames = sink.frames;
  sink = null;
  ffmpeg.stdin.end();
  await exited;
  writeFileSync(join(PUB, "footage", `${id}.json`), JSON.stringify({ id, about: info.about, fps: 30, ss: SS, from, to, renderer, frames: log }, null, 1));
  const secs = (Date.now() - t0) / 1000;
  console.log(`${id}: ${frames} frames (${(frames / 30).toFixed(2)} s) in ${secs.toFixed(1)} s → ${out}`);
  if (frames !== to - from) throw new Error(`${id}: wrote ${frames} frames, expected ${to - from}`);
}

async function sheet(ids) {
  if (flag("obs", null)) await page.evaluate(v => { globalThis.__obs = v; }, Number(flag("obs", "0.7")));
  if (flag("gain", null)) await page.evaluate(v => { globalThis.__gain = v; }, Number(flag("gain", "1")));
  const at = flag("at", "0.15,0.5,0.85").split(",").map(Number);
  const rows = [];
  for (const id of ids) {
    const info = await page.evaluate(id => window.__film.info(id), id);
    const cells = [];
    for (const f of at) {
      const t = Math.round(f * info.seconds * 30) / 30;
      const url = await page.evaluate(([id, t]) => window.__film.still(id, t, 1), [id, t]);
      const file = join(PUB, "stills", `sheet-${id}-${Math.round(t * 30)}.png`);
      writeFileSync(file, Buffer.from(url.split(",")[1], "base64"));
      cells.push(file);
    }
    rows.push({ id, cells });
    console.log(`${id}: ${at.map(f => (f * info.seconds).toFixed(1)).join(", ")} s`);
  }
  const inputs = rows.flatMap(r => r.cells.flatMap(c => ["-i", c]));
  const n = rows.length * at.length;
  const layout = rows.flatMap((r, y) => at.map((_, x) => `${x * 640}_${y * 360}`)).join("|");
  const scaled = Array.from({ length: n }, (_, i) => `[${i}]scale=640:360[s${i}]`).join(";");
  const out = join(PUB, "stills", "sheet.jpg");
  await new Promise((ok, fail) => spawn("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex",
    `${scaled};${Array.from({ length: n }, (_, i) => `[s${i}]`).join("")}xstack=inputs=${n}:layout=${layout}`, "-q:v", "3", out],
  { stdio: "inherit" }).on("exit", c => (c === 0 ? ok() : fail(new Error(`ffmpeg ${c}`)))));
  console.log(out);
}

try {
  if (SHEET) {
    const all = await page.evaluate(() => window.__film.shots);
    await sheet(positional.length ? positional : all);
  } else if (STILLS) {
    const [id, ...times] = positional;
    await stills(id, times);
  } else {
    const all = await page.evaluate(() => window.__film.shots);
    const ids = positional.includes("all") ? all : positional;
    for (const id of ids) {
      if (!all.includes(id)) throw new Error(`no shot "${id}" (have: ${all.join(", ")})`);
      await take(id);
    }
  }
} finally {
  await browser.close();
  server.close();
}
