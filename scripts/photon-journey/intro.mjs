#!/usr/bin/env node
/**
 * The intro's two filmed shots (v04 on), from a spec build.py writes (edit/intro-spec.json):
 *   code.mp4  the scene code scrolling (hydrogen.js: the exact hydrogen atom the atom scene draws), in an editor-like page
 *   page.mp4  the photon lab page itself, UI on: a cursor switches scenes, drags the time bar, opens 「哪些是真的」
 * Like capture.mjs, no clock is read: frame n shows the state at n / fps, so a frame never depends on how long the GPU
 * took. Only the page is filmed (no browser chrome, address bar or account): a 1280 x 720 viewport at 1.5x = 1920 x 1080.
 *
 *   node scripts/photon-journey/intro.mjs <intro-spec.json> [code|page ...]
 */
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { readFileSync, renameSync } from "node:fs";
const { chromium } = createRequire("/Users/yqin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/package.json")("playwright");

const [specPath, ...only] = process.argv.slice(2);
if (!specPath) { console.error("usage: intro.mjs <intro-spec.json> [code|page ...]"); process.exit(1); }
const spec = JSON.parse(readFileSync(specPath, "utf8"));
const FPS = spec.fps, VW = 1280, VH = 720, DPR = 1.5, QUALITY = 1.6;
const want = name => !only.length || only.includes(name);

const browser = await chromium.launch({ headless: true, channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const errors = [];

function encoder(out) {
  const part = `${out}.part.mp4`;
  const ff = spawn("ffmpeg", ["-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "png", "-i", "-",
    "-vf", "scale=1920:1080:flags=lanczos,scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p",
    "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
    "-c:v", "libx264", "-preset", "slow", "-crf", "12", "-r", String(FPS), part], { stdio: ["pipe", "inherit", "inherit"] });
  return {
    async write(png) { if (!ff.stdin.write(png)) await new Promise(r => ff.stdin.once("drain", r)); },
    async close() {
      ff.stdin.end();
      const code = await new Promise(r => ff.on("close", r));
      if (code !== 0) throw new Error(`ffmpeg failed on ${out}`);
      renameSync(part, out);
    },
  };
}

const ease = u => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const lerp = (a, b, u) => a + (b - a) * u;

// ------------------------------------------------------------------------------------------------ the code
if (want("code")) {
  const c = spec.code;
  const src = readFileSync(c.file, "utf8").split("\n").slice(c.lines[0] - 1, c.lines[1]);
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const KW = /\b(export|const|let|function|return|for|if|throw|new|of|in)\b/g;
  const paint = line => {
    const cut = line.search(/\/\/|^\s*\/?\*\*?|^\s*\*/);
    const code = cut >= 0 ? line.slice(0, cut) : line;
    const note = cut >= 0 ? line.slice(cut) : "";
    const body = esc(code)
      .replace(/`[^`]*`/g, m => `<i class=s>${m}</i>`)
      .replace(KW, "<b>$1</b>")
      .replace(/\b(\d+(\.\d+)?)\b/g, "<u>$1</u>")
      .replace(/\b(radial|angular|state|psi|factorial|binomial|horner)\b(?=\s*\()/g, "<em>$1</em>");
    return body + (note ? `<i class=c>${esc(note)}</i>` : "");
  };
  const rows = src.map((l, i) => `<div class=row><span class=n>${c.lines[0] + i}</span><span class=t>${paint(l) || " "}</span></div>`).join("");
  const html = `<!doctype html><meta charset=utf-8><style>
    html,body{margin:0;height:100%;background:#05060b;overflow:hidden}
    .tab{position:fixed;top:0;left:0;right:0;height:42px;background:#0b0d18;border-bottom:1px solid rgba(160,175,230,.18);
      font:500 15px/42px "IBM Plex Mono",ui-monospace,Menlo,monospace;color:#e9ecf6;padding-left:28px;z-index:2}
    .tab span{color:#8f97b3}
    .code{position:absolute;top:60px;left:0;right:0;font:400 20px/32px "IBM Plex Mono",ui-monospace,"SF Mono",Menlo,monospace;color:#e9ecf6}
    .row{display:flex;white-space:pre}.n{width:64px;text-align:right;padding-right:26px;color:#4a5170;flex:none}
    b{font-weight:500;color:#9db4ff}u{text-decoration:none;color:#ffb77a}em{font-style:normal;color:#8ff0d0}
    i.s{font-style:normal;color:#ffd58a}i.c{font-style:normal;color:#6f7aa3}
  </style><div class=tab>photon / <span>hydrogen.js</span></div><div class=code id=code>${rows}</div>`;
  const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: DPR });
  page.on("pageerror", e => errors.push(e.message));
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  const enc = encoder(c.out);
  for (let n = 0; n < c.frames; n += 1) {
    const u = ease(n / Math.max(1, c.frames - 1));
    const y = -32 * lerp(c.scroll[0], c.scroll[1], u);
    await page.evaluate(y => { document.getElementById("code").style.transform = `translateY(${y}px)`; }, y);
    await enc.write(await page.screenshot({ type: "png" }));
  }
  await enc.close();
  await page.close();
  console.log(`code: ${c.frames} frames -> ${c.out}`);
}

// ------------------------------------------------------------------------------------------------ the page
if (want("page")) {
  const p = spec.page;
  const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: DPR });
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(`file://${spec.stage}?t=0&w=1920&h=1080`);
  await page.waitForFunction(() => window.__labReady === true, null, { timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  console.log("renderer:", await page.evaluate(() => window.__lab.renderer));
  // a cursor and a click ring, drawn by the page itself so they land in the screenshot
  await page.addStyleTag({ content: `
    #fakeCursor{position:fixed;left:0;top:0;width:26px;height:26px;z-index:50;pointer-events:none;filter:drop-shadow(0 2px 4px rgba(0,0,0,.6))}
    #fakeRing{position:fixed;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:2px solid #9db4ff;
      z-index:49;pointer-events:none;opacity:0}
    .sheet{transition:none!important}` });
  await page.evaluate(() => {
    const c = document.createElement("div");
    c.id = "fakeCursor";
    c.innerHTML = `<svg viewBox="0 0 26 26" width="26" height="26"><path d="M3 2 L3 21 L8 16.5 L11.5 24 L14.6 22.6 L11.2 15.2 L18 15 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
    const r = document.createElement("div");
    r.id = "fakeRing";
    document.body.append(c, r);
  });
  const box = await page.evaluate(() => {
    const r = el => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; };
    const scenes = {};
    for (const b of document.getElementById("scenes").children) scenes[b.dataset.id] = r(b);
    return { scenes, scrub: r(document.getElementById("scrub")), real: r(document.getElementById("realBtn")) };
  });
  const mid = b => [b[0] + b[2] / 2, b[1] + b[3] / 2];
  const at = (b, v) => [b[0] + 8 + (b[2] - 16) * v, b[1] + b[3] / 2];   // a point on the time bar (the thumb is inset)

  // The choreography, in seconds from the shot's start (build.py sets the beats to the narration): scene A plays; a
  // click switches to B, another to C; the time bar is dragged on C; a last click opens 「哪些是真的」.
  const P = p.frames / FPS;
  const [A, B, C] = p.scenes;                         // [{id, t, loop}] ×3
  const T = p.beats;                                  // {click1, click2, press, release, click3}
  const v0 = ((C.t + (T.press - T.click2)) % C.loop) / C.loop, v1 = Math.min(0.97, v0 + p.drag);
  const start = [VW * 0.62, VH * 0.58];
  const path = [
    [0, ...start], [T.click1 - 0.15, ...mid(box.scenes[B.id])], [T.click1 + 0.2, ...mid(box.scenes[B.id])],
    [T.click2 - 0.15, ...mid(box.scenes[C.id])], [T.click2 + 0.2, ...mid(box.scenes[C.id])],
    [T.press - 0.1, ...at(box.scrub, v0)], [T.press, ...at(box.scrub, v0)], [T.release, ...at(box.scrub, v1)],
    [T.release + 0.15, ...at(box.scrub, v1)], [T.click3 - 0.12, ...mid(box.real)], [P, ...mid(box.real)],
  ];
  const cursor = s => {
    for (let i = 0; i < path.length - 1; i += 1) {
      const [t0, x0, y0] = path[i], [t1, x1, y1] = path[i + 1];
      if (s <= t1) { const u = ease((s - t0) / Math.max(1e-6, t1 - t0)); return [lerp(x0, x1, u), lerp(y0, y1, u)]; }
    }
    return path[path.length - 1].slice(1);
  };
  const enc = encoder(p.out);
  for (let n = 0; n < p.frames; n += 1) {
    const s = n / FPS;
    let scene, t;
    if (s < T.click1) { scene = A.id; t = A.t + s; }
    else if (s < T.click2) { scene = B.id; t = B.t + (s - T.click1); }
    else if (s < T.press) { scene = C.id; t = C.t + (s - T.click2); }
    else if (s < T.release) { scene = C.id; t = lerp(v0, v1, ease((s - T.press) / (T.release - T.press))) * C.loop; }
    else { scene = C.id; t = v1 * C.loop + (s - T.release); }
    const [cx, cy] = cursor(s);
    const clicks = [T.click1, T.click2, T.click3];
    const since = Math.min(...clicks.map(c => (s >= c ? s - c : Infinity)), s >= T.press && s < T.release + 0.4 ? 0.05 : Infinity);
    const ring = since < 0.45 ? since / 0.45 : null;
    const sheet = s >= T.click3 ? Math.min(1, (s - T.click3) / 0.3) : 0;
    const png = await page.evaluate(async ([t, scene, q, cx, cy, ring, sheet]) => {
      window.__lab.frame(t, scene, { scale: 1, quality: q });
      const el = document.getElementById("sheet");
      el.hidden = sheet <= 0;
      document.getElementById("realBtn").setAttribute("aria-expanded", String(sheet > 0));
      el.style.transform = `translateX(${(1 - (1 - (1 - sheet) ** 3)) * 40}px)`;
      el.style.opacity = String(sheet);
      document.getElementById("fakeCursor").style.transform = `translate(${cx - 3}px, ${cy - 2}px)`;
      const r = document.getElementById("fakeRing");
      r.style.left = `${cx}px`; r.style.top = `${cy}px`;
      r.style.opacity = ring == null ? "0" : String(0.9 * (1 - ring));
      r.style.transform = `scale(${ring == null ? 0.4 : 0.4 + 0.8 * ring})`;
      await new Promise(requestAnimationFrame);
      return true;
    }, [t, scene, QUALITY, cx, cy, ring, sheet]);
    void png;
    await enc.write(await page.screenshot({ type: "png" }));
  }
  await enc.close();
  console.log(`page: ${p.frames} frames -> ${p.out}`, JSON.stringify(T));
}

if (errors.length) { console.log("page errors:", errors.join(" | ")); process.exitCode = 1; }
await browser.close();
