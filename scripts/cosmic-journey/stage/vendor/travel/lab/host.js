/**
 * The Space Travel lab's renderer: a plain WebGL2 executor for the style
 * contract (see ../styles/index.js). The museum chamber and the film harness
 * run the SAME style draws through three.js; this host exists so a style can
 * be judged — and timed — on its own, in any browser, including the iPad.
 */
import { BB_TABLE, LUMA, RELATIVITY_GLSL, blackbodyGlsl } from "../physics.js";

const HEADER = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;
uniform vec2 uRes;
uniform mat3 uCam;
uniform float uTanHalf;
uniform vec3 uEye;
uniform float uTime;
uniform float uPhi;
uniform float uTbg;
uniform float uApproach;
uniform float uPixOmega;
uniform float uExposure;
`;

const FULL_VS = /* glsl */ `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const SKY_MAIN = /* glsl */ `
out vec4 outColor;
void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;
  vec3 rd = normalize(uCam * vec3(p * uTanHalf, -1.0));
  vec3 e = travelSky(uEye, rd) * uExposure;
  float Y = dot(e, vec3(${LUMA.join(", ")}));
  vec3 c = Y > 0.0 ? e * (1.0 - exp(-Y)) / Y : vec3(0.0);
  outColor = vec4(pow(min(c, vec3(1.0)), vec3(1.0 / 2.2)), 1.0);
}`;

/** The same sky drawn into an equirectangular map (2:1), for a ship to reflect. lon 0 = −Z (ahead). */
const EQ_MAIN = /* glsl */ `
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float lon = (uv.x - 0.5) * 6.2831853;
  float lat = (uv.y - 0.5) * 3.14159265;
  vec3 rd = vec3(sin(lon) * cos(lat), sin(lat), -cos(lon) * cos(lat));
  vec3 e = travelSky(uEye, rd) * uExposure;
  float Y = dot(e, vec3(${LUMA.join(", ")}));
  vec3 c = Y > 0.0 ? e * (1.0 - exp(-Y)) / Y : vec3(0.0);
  outColor = vec4(pow(min(c, vec3(1.0)), vec3(1.0 / 2.2)), 1.0);
}`;

const POINT_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vCol;
in float vY;
out vec4 outColor;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0 || vY <= 0.0) discard;
  float core = exp(-r2 * 10.0), halo = exp(-r2 * 3.0) * 0.18 * min(1.0, vY * 0.1);
  float I = 1.0 - exp(-vY * (core + halo));
  outColor = vec4(pow(vCol * I, vec3(1.0 / 2.2)), 1.0);
}`;

/** The chamber's glass ribs, so a style is judged where it will be seen. */
const RIB_FS = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform mat3 uCam;
uniform float uTanHalf;
out vec4 outColor;
float lineAA(float x, float fw, float w) { float d = abs(fract(x + 0.5) - 0.5); return 1.0 - smoothstep(w, w + fw * 1.2, d); }
float azWidth(float az) { return min(fwidth(az), fwidth(fract(az + 0.5))); }
void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;
  vec3 dir = normalize(uCam * vec3(p * uTanHalf, -1.0));
  vec3 eye = vec3(0.0, -0.35, 0.0);
  float a = dot(dir.xy, dir.xy), b = 2.0 * dot(eye.xy, dir.xy), cc = dot(eye.xy, eye.xy) - 9.0;
  float t = (-b + sqrt(b * b - 4.0 * a * cc)) / (2.0 * a);
  vec3 hit = eye + dir * t;
  float rib = 0.0;
  if (hit.z < -10.0 || a < 1e-6) {
    vec3 oc = eye - vec3(0.0, 0.0, -10.0);
    float bq = dot(oc, dir), c2 = dot(oc, oc) - 9.0;
    vec3 h = eye + dir * (-bq + sqrt(bq * bq - c2)) - vec3(0.0, 0.0, -10.0);
    float az = atan(h.y, h.x) / 6.2832 * 8.0;
    float el = asin(clamp(-h.z / 3.0, -1.0, 1.0)) / 1.5708;
    rib = max(lineAA(az, azWidth(az), 0.006) * smoothstep(0.92, 0.75, el), lineAA(el * 2.0, fwidth(el * 2.0), 0.005) * step(el, 0.9));
  } else if (hit.z < 4.0) {
    float az = atan(hit.y, hit.x) / 6.2832 * 8.0;
    rib = max(lineAA(az, azWidth(az), 0.006), lineAA(hit.z / 2.0, fwidth(hit.z / 2.0), 0.006));
  }
  outColor = vec4(vec3(0.62, 0.78, 0.92), rib * 0.10);
}`;

/** Upscales a reduced-resolution sky (styles that set `skyScale`). */
const BLIT_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uRes;
out vec4 outColor;
void main() { outColor = texture(uSrc, gl_FragCoord.xy / uRes); }`;

export function createLabHost(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
  if (!gl) throw new Error("WebGL2 is not available in this browser.");

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      throw new Error(log + "\n" + src.split("\n").map((l, i) => `${i + 1}: ${l}`).join("\n").slice(0, 4000));
    }
    return sh;
  };
  const link = (vs, fs) => {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i += 1) {
      const info = gl.getActiveUniform(p, i);
      u[info.name.replace(/\[0\]$/, "")] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  };

  const bbTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, bbTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, BB_TABLE.N, 1, 0, gl.RGBA, gl.FLOAT, BB_TABLE.data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const quadVao = (program) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    const loc = gl.getAttribLocation(program.p, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return vao;
  };

  const ribs = link(FULL_VS, RIB_FS);
  const ribsVao = quadVao(ribs);
  const blit = link(FULL_VS, BLIT_FS);
  const blitVao = quadVao(blit);
  /** One reusable offscreen target for reduced-resolution skies. */
  const low = { tex: gl.createTexture(), fb: gl.createFramebuffer(), w: 0, h: 0 };
  function lowTarget(w, h) {
    if (low.w !== w || low.h !== h) {
      gl.bindTexture(gl.TEXTURE_2D, low.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, low.fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, low.tex, 0);
      low.w = w;
      low.h = h;
    }
    return low;
  }
  const compiled = new Map();
  const shared = blackbodyGlsl() + RELATIVITY_GLSL;

  function build(style) {
    if (compiled.has(style.id)) return compiled.get(style.id);
    const sky = link(FULL_VS, HEADER + shared + style.sky + SKY_MAIN);
    const skyEq = link(FULL_VS, HEADER + shared + style.sky + EQ_MAIN);
    const entry = { sky, skyVao: quadVao(sky), skyEq, skyEqVao: quadVao(skyEq), points: null, pointsEq: null, textures: [] };
    if (style.points) {
      const P = style.points;
      const attrs = P.attributes.map(([name, size]) => `in ${size === 1 ? "float" : `vec${size}`} ${name};`).join("\n");
      const pointVs = (equirect) => HEADER + attrs + `
uniform mat3 uView;
uniform float uAspect;
uniform float uPx;
out vec3 vCol;
out float vY;
` + shared + P.glsl + `
void main() {
  vec3 d; vec3 e;
  if (!travelPoint(d, e)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vY = 0.0; return; }
  ${equirect ? `
  float lon = atan(d.x, -d.z), lat = asin(clamp(d.y, -1.0, 1.0));
  gl_Position = vec4(lon / 3.14159265, lat / 1.5707963, 0.0, 1.0);` : `
  vec3 v = uView * d;
  if (v.z > -1e-4) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vY = 0.0; return; }
  gl_Position = vec4(v.x / (-v.z) / (uTanHalf * uAspect), v.y / (-v.z) / uTanHalf, 0.0, 1.0);`}
  e *= uExposure;
  float Y = dot(e, vec3(${LUMA.join(", ")}));
  if (Y < 0.004) { gl_PointSize = 0.0; vY = 0.0; return; }
  vCol = e / max(e.r, max(e.g, e.b));
  vY = Y;
  gl_PointSize = clamp(2.4 + 2.1 * log2(1.0 + Y), 2.0, 30.0) * uPx;
}`;
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, style.pointData(), gl.STATIC_DRAW);
      const variant = (equirect) => {
        const prog = link(pointVs(equirect), POINT_FS);
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        for (const [name, size, offset] of P.attributes) {
          const loc = gl.getAttribLocation(prog.p, name);
          if (loc < 0) continue;
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, size, gl.FLOAT, false, P.stride * 4, offset * 4);
        }
        gl.bindVertexArray(null);
        return { prog, vao, count: P.count };
      };
      entry.points = variant(false);
      entry.pointsEq = variant(true);
    }
    // 3-D data textures a style asks for (generated on the CPU, host-agnostic).
    for (const t of style.textures ?? []) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_3D, tex);
      const { size, data, mipmaps } = t.generate();
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, size, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, data);
      if (mipmaps) gl.generateMipmap(gl.TEXTURE_3D);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, w, gl.REPEAT);
      entry.textures.push({ name: t.name, tex });
    }
    entry.dataTex = new Map(); // name -> { tex, key }
    compiled.set(style.id, entry);
    return entry;
  }

  /** Float tables a style computes in JS (geodesic outcomes); re-uploaded only when their key changes. */
  function syncDataTextures(entry, tables) {
    for (const [name, t] of Object.entries(tables ?? {})) {
      let slot = entry.dataTex.get(name);
      if (!slot) {
        slot = { tex: gl.createTexture(), key: null };
        entry.dataTex.set(name, slot);
      }
      if (slot.key === t.key) continue;
      gl.bindTexture(gl.TEXTURE_2D, slot.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, t.width, t.height, 0, gl.RGBA, gl.FLOAT, t.data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      slot.key = t.key;
    }
  }

  const setUniform = (prog, name, [kind, value]) => {
    const loc = prog.u[name];
    if (loc == null) return;
    if (kind === "1f") gl.uniform1f(loc, value);
    else if (kind === "2f") gl.uniform2fv(loc, value);
    else if (kind === "3f") gl.uniform3fv(loc, value);
    else if (kind === "4f") gl.uniform4fv(loc, value);
    else if (kind === "1i") gl.uniform1i(loc, value);
    else if (kind === "m3") gl.uniformMatrix3fv(loc, false, value);
  };

  /** Camera basis from yaw/pitch; the flight axis is −Z. */
  function camera(yaw, pitch) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const right = [cy, 0, -sy];
    const up = [sy * sp, cp, cy * sp];
    const back = [sy * cp, -sp, cy * cp];
    const cam = new Float32Array([...right, ...up, ...back]);
    const view = new Float32Array([cam[0], cam[3], cam[6], cam[1], cam[4], cam[7], cam[2], cam[5], cam[8]]);
    return { cam, view };
  }

  /**
   * Draw one frame of `style` for `state` ({ time, phi, tbg, progress, approach })
   * and `view` ({ yaw, pitch, fovY, ribs, dpr }), into the canvas or a given framebuffer size.
   */
  function render(style, state, view, target = null) {
    const entry = build(style);
    const W = target ? target.width : canvas.width;
    const H = target ? target.height : canvas.height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
    gl.viewport(0, 0, W, H);
    const tanHalf = Math.tan((view.fovY ?? (72 * Math.PI) / 180) / 2);
    const pixelAngle = (2 * tanHalf) / H;
    const frame = style.frame({ ...state, pixelAngle });
    syncDataTextures(entry, frame.tables);
    const { cam, view: viewM } = camera(view.yaw ?? 0, view.pitch ?? 0);
    const common = (prog, w = W, h = H) => {
      gl.uniform2f(prog.u.uRes, w, h);
      if (prog.u.uCam) gl.uniformMatrix3fv(prog.u.uCam, false, cam);
      gl.uniform1f(prog.u.uTanHalf, tanHalf);
      if (prog.u.uEye) gl.uniform3f(prog.u.uEye, 0, 0, 0);
      if (prog.u.uTime) gl.uniform1f(prog.u.uTime, state.time);
      if (prog.u.uPhi) gl.uniform1f(prog.u.uPhi, state.phi);
      if (prog.u.uTbg) gl.uniform1f(prog.u.uTbg, state.tbg);
      if (prog.u.uApproach) gl.uniform1f(prog.u.uApproach, state.approach ?? 0);
      if (prog.u.uPixOmega) gl.uniform1f(prog.u.uPixOmega, pixelAngle * pixelAngle);
      if (prog.u.uExposure) gl.uniform1f(prog.u.uExposure, frame.exposure);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, bbTex);
      if (prog.u.uBB) gl.uniform1i(prog.u.uBB, 0);
      entry.textures.forEach((t, i) => {
        gl.activeTexture(gl.TEXTURE1 + i);
        gl.bindTexture(gl.TEXTURE_3D, t.tex);
        if (prog.u[t.name]) gl.uniform1i(prog.u[t.name], 1 + i);
      });
      let unit = 1 + entry.textures.length;
      for (const [name, slot] of entry.dataTex) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, slot.tex);
        if (prog.u[name]) gl.uniform1i(prog.u[name], unit);
        unit += 1;
      }
      for (const [name, u] of Object.entries(frame.uniforms)) setUniform(prog, name, u);
    };

    gl.disable(gl.BLEND);
    const scale = style.skyScale ?? 1;
    if (scale < 1) {
      // Smooth volumetric skies lose nothing at half resolution and cost a quarter.
      const lw = Math.max(1, Math.round(W * scale));
      const lh = Math.max(1, Math.round(H * scale));
      const t = lowTarget(lw, lh);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
      gl.viewport(0, 0, lw, lh);
      gl.useProgram(entry.sky.p);
      gl.bindVertexArray(entry.skyVao);
      common(entry.sky, lw, lh);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
      gl.viewport(0, 0, W, H);
      gl.useProgram(blit.p);
      gl.bindVertexArray(blitVao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.uniform1i(blit.u.uSrc, 0);
      gl.uniform2f(blit.u.uRes, W, H);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      gl.useProgram(entry.sky.p);
      gl.bindVertexArray(entry.skyVao);
      common(entry.sky);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    if (entry.points) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      const P = entry.points;
      gl.useProgram(P.prog.p);
      gl.bindVertexArray(P.vao);
      common(P.prog);
      gl.uniformMatrix3fv(P.prog.u.uView, false, viewM);
      gl.uniform1f(P.prog.u.uAspect, W / H);
      gl.uniform1f(P.prog.u.uPx, view.dpr ?? 1);
      gl.drawArrays(gl.POINTS, 0, P.count);
    }

    if (view.ribs) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(ribs.p);
      gl.bindVertexArray(ribsVao);
      gl.uniform2f(ribs.u.uRes, W, H);
      gl.uniformMatrix3fv(ribs.u.uCam, false, cam);
      gl.uniform1f(ribs.u.uTanHalf, tanHalf);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    return frame;
  }

  /**
   * Draw the style's whole sky, as seen from the ship, into an equirectangular
   * target ({ fb, width, height }) — the environment a ship's hull reflects.
   */
  function renderEquirect(style, state, target) {
    const entry = build(style);
    const W = target.width, H = target.height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
    gl.viewport(0, 0, W, H);
    const pixelAngle = Math.PI / H;
    const frame = style.frame({ ...state, pixelAngle });
    syncDataTextures(entry, frame.tables);
    const bind = (prog) => {
      gl.uniform2f(prog.u.uRes, W, H);
      if (prog.u.uEye) gl.uniform3f(prog.u.uEye, 0, 0, 0);
      if (prog.u.uTime) gl.uniform1f(prog.u.uTime, state.time);
      if (prog.u.uPhi) gl.uniform1f(prog.u.uPhi, state.phi);
      if (prog.u.uTbg) gl.uniform1f(prog.u.uTbg, state.tbg);
      if (prog.u.uApproach) gl.uniform1f(prog.u.uApproach, state.approach ?? 0);
      if (prog.u.uPixOmega) gl.uniform1f(prog.u.uPixOmega, pixelAngle * pixelAngle);
      if (prog.u.uExposure) gl.uniform1f(prog.u.uExposure, frame.exposure);
      if (prog.u.uTanHalf) gl.uniform1f(prog.u.uTanHalf, 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, bbTex);
      if (prog.u.uBB) gl.uniform1i(prog.u.uBB, 0);
      entry.textures.forEach((t, i) => {
        gl.activeTexture(gl.TEXTURE1 + i);
        gl.bindTexture(gl.TEXTURE_3D, t.tex);
        if (prog.u[t.name]) gl.uniform1i(prog.u[t.name], 1 + i);
      });
      let unit = 1 + entry.textures.length;
      for (const [name, slot] of entry.dataTex) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, slot.tex);
        if (prog.u[name]) gl.uniform1i(prog.u[name], unit);
        unit += 1;
      }
      for (const [name, u] of Object.entries(frame.uniforms)) setUniform(prog, name, u);
    };
    gl.disable(gl.BLEND);
    gl.useProgram(entry.skyEq.p);
    gl.bindVertexArray(entry.skyEqVao);
    bind(entry.skyEq);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (entry.pointsEq) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      const P = entry.pointsEq;
      gl.useProgram(P.prog.p);
      gl.bindVertexArray(P.vao);
      bind(P.prog);
      gl.uniform1f(P.prog.u.uPx, 1);
      gl.drawArrays(gl.POINTS, 0, P.count);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return frame;
  }

  /** An offscreen RGBA8 target with linear filtering (for environments). */
  function createTarget(width, height, wrapS = gl.REPEAT) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fb, width, height };
  }

  /**
   * Time a style honestly: N frames into an offscreen target of the given size,
   * then a 1-pixel readPixels, which cannot return until the GPU has finished
   * them all (gl.finish() alone is a no-op in browsers).
   */
  function benchmark(style, state, view, width, height, frames = 40) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const target = { fb, width, height };
    const px = new Uint8Array(4);
    render(style, state, view, target); // compile + warm
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t0 = performance.now();
    for (let i = 0; i < frames; i += 1) render(style, { ...state, time: state.time + i / 60 }, view, target);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const ms = (performance.now() - t0) / frames;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
    gl.deleteTexture(tex);
    return ms;
  }

  return { gl, render, renderEquirect, createTarget, benchmark, build };
}
