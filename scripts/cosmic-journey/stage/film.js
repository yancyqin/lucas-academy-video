/**
 * The cosmic-journey film's stage: every shader shot of the film, drawn frame by frame.
 *
 * A shot is a pure function of its frame number (shots.js): frame n → { style, state, cam, ship }. Nothing here reads
 * a clock, so a frame is the same whatever the machine does, and capture.mjs can ask for any frame in any order.
 * Each frame is rendered SS× larger into a half-float target (the vendored host draws the sky and the stars, the
 * ported ship draws the hull), then box-filtered down to 1920×1080 in linear light with a one-LSB triangular dither,
 * so the dark gradients survive the 8-bit encode.
 *
 *   window.__film.shots                 ids
 *   window.__film.info(id)              { seconds, frames }
 *   window.__film.still(id, t, ss)      draw the frame at t seconds, return a PNG data URL
 *   window.__film.capture(id, opts)     draw frames [from, to) and POST each one's RGBA pixels to opts.url
 */
import { createLabHost } from "./vendor/travel/lab/host.js";
import { createShip } from "./ship.js";
import { FPS, SHOTS } from "./shots.js";

const W = 1920;
const H = 1080;
const canvas = document.getElementById("view");
canvas.width = W;
canvas.height = H;
const host = createLabHost(canvas);
const gl = host.gl;
if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("EXT_color_buffer_float is missing");
const ship = createShip(gl, host);

// ---------- the supersampled target ----------
const targets = new Map();
function target(ss) {
  if (targets.has(ss)) return targets.get(ss);
  const width = W * ss, height = H * ss;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const depth = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`film target incomplete: 0x${status.toString(16)}`);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const t = { tex, fb, width, height };
  targets.set(ss, t);
  return t;
}

// ---------- the down-filter: SS×SS box in linear light, then dither, to the canvas ----------
const POST_VS = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;
const POST_FS = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform int uSS;
uniform float uGain;
out vec4 outColor;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  ivec2 o = ivec2(gl_FragCoord.xy) * uSS;
  vec3 s = vec3(0.0);
  for (int y = 0; y < uSS; y++) for (int x = 0; x < uSS; x++) s += pow(max(texelFetch(uSrc, o + ivec2(x, y), 0).rgb, 0.0), vec3(2.2));
  s = s / float(uSS * uSS) * uGain;
  vec3 c = pow(min(s, vec3(1.0)), vec3(1.0 / 2.2));
  // triangular dither, one 8-bit step wide
  float d = h(gl_FragCoord.xy) - h(gl_FragCoord.xy + 17.17);
  outColor = vec4(c + d / 255.0, 1.0);
}`;
function linkPost() {
  const sh = (type, text) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, POST_VS));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, POST_FS));
  gl.linkProgram(p);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(p, "aPos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return { p, vao, u: n => gl.getUniformLocation(p, n) };
}
const post = linkPost();

/** Draw frame n of a shot to the canvas; returns what it drew, for the per-frame log. */
function drawFrame(shot, n, ss) {
  const t = n / FPS;
  const f = shot.at(t, n);
  const tgt = target(ss);
  const view = { yaw: f.cam.yaw, pitch: f.cam.pitch, fovY: (f.cam.fov * Math.PI) / 180, ribs: false, dpr: ss };
  const alpha = f.ship?.alpha ?? 0;
  if (alpha > 0.002) host.renderEquirect(f.style, f.state, ship.env);
  const frame = host.render(f.style, f.state, view, tgt);
  if (alpha > 0.002) ship.draw(tgt, view, f.cam.dist, alpha, f.ship.mode ?? 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, W, H);
  gl.disable(gl.BLEND);
  gl.useProgram(post.p);
  gl.bindVertexArray(post.vao);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tgt.tex);
  gl.uniform1i(post.u("uSrc"), 0);
  gl.uniform1i(post.u("uSS"), ss);
  gl.uniform1f(post.u("uGain"), f.gain ?? 1);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindVertexArray(null);
  return {
    n,
    t: Math.round(t * 1000) / 1000,
    style: f.style.id,
    phi: f.state.phi,
    gamma: Math.cosh(f.state.phi),
    tbg: f.state.tbg,
    progress: f.state.progress ?? null,
    cam: { yaw: f.cam.yaw, pitch: f.cam.pitch, fov: f.cam.fov, dist: f.cam.dist ?? 0 },
    shipAlpha: alpha,
    exposure: frame.exposure,
    readout: frame.readout ?? {},
    note: f.note ?? null,
  };
}

const framesOf = shot => Math.round(shot.seconds * FPS);

window.__film = {
  W,
  H,
  FPS,
  shots: Object.keys(SHOTS),
  info(id) {
    const shot = SHOTS[id];
    return { seconds: shot.seconds, frames: framesOf(shot), about: shot.about ?? "" };
  },
  still(id, t, ss = 2) {
    drawFrame(SHOTS[id], Math.round(t * FPS), ss);
    return canvas.toDataURL("image/png");
  },
  async capture(id, { from = 0, to = null, ss = 2, url = "/frame" } = {}) {
    const shot = SHOTS[id];
    const end = to ?? framesOf(shot);
    const px = new Uint8Array(W * H * 4);
    const log = [];
    for (let n = from; n < end; n += 1) {
      log.push(drawFrame(shot, n, ss));
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const r = await fetch(url, { method: "POST", body: px });
      if (!r.ok) throw new Error(`frame ${n}: ${r.status}`);
    }
    return log;
  },
};
document.title = "ready";
