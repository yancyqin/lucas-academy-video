/**
 * The film's ship: a port of the Space Travel ship test (vendor/travel/lab/ship.js, sha in vendor/travel/SOURCE.md),
 * which is a page script and cannot be imported. The teardrop mesh, its shaders, CHASE, cameraMove and mat4VP are
 * copied VERBATIM (the owner approved the push-in on that page); only the GL plumbing around them is new, so the ship
 * can draw into the film's supersampled target instead of the canvas.
 */
const L = 3.5;    // length, m (small: owner 2026-11-29)
const R = 0.68;   // fattest radius, m
const NU = 140, NV = 72;
function teardrop() {
  // u = 0 the POINT, leading (−Z, ahead); u = π the round end, trailing (+Z); r = R'·sin u·sin^1.6(u/2)
  const m = 1.6;
  const raw = u => Math.sin(u) * Math.pow(Math.sin(u / 2), m);
  let peak = 0;
  for (let i = 0; i <= 1000; i += 1) peak = Math.max(peak, raw((Math.PI * i) / 1000));
  const radius = u => (R * raw(u)) / peak;
  const z = u => -(L / 2) * Math.cos(u);
  const pos = [], nor = [], idx = [];
  for (let i = 0; i <= NU; i += 1) {
    const u = (Math.PI * i) / NU;
    const du = 1e-4;
    const dr = (radius(Math.min(Math.PI, u + du)) - radius(Math.max(0, u - du))) / (2 * du);
    const dz = (z(Math.min(Math.PI, u + du)) - z(Math.max(0, u - du))) / (2 * du);
    // outward normal in the (radial, z) plane: perpendicular to the profile tangent (dr, dz)
    let nr = dz, nz = -dr;
    const nl = Math.hypot(nr, nz) || 1;
    nr /= nl; nz /= nl;
    if (nr < 0) { nr = -nr; nz = -nz; }
    for (let j = 0; j <= NV; j += 1) {
      const a = (2 * Math.PI * j) / NV;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(radius(u) * ca, radius(u) * sa, z(u));
      nor.push(nr * ca, nr * sa, nz);
    }
  }
  for (let i = 0; i < NU; i += 1) {
    for (let j = 0; j < NV; j += 1) {
      const a = i * (NV + 1) + j, b = a + NV + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx) };
}

const SHIP_VS = `#version 300 es
in vec3 aPos;
in vec3 aNor;
uniform mat4 uVP;
out vec3 vP;
out vec3 vN;
void main() { vP = aPos; vN = aNor; gl_Position = uVP * vec4(aPos, 1.0); }`;

const SHIP_FS = `#version 300 es
precision highp float;
in vec3 vP;
in vec3 vN;
uniform sampler2D uEnv;
uniform vec3 uCam;
uniform int uMode;
uniform float uAlpha;
out vec4 outColor;
vec3 env(vec3 d) {
  float lon = atan(d.x, -d.z), lat = asin(clamp(d.y, -1.0, 1.0));
  return pow(texture(uEnv, vec2(lon / 6.2831853 + 0.5, lat / 3.14159265 + 0.5)).rgb, vec3(2.2));
}
void main() {
  vec3 N = normalize(vN);
  vec3 I = normalize(vP - uCam);
  if (dot(I, N) > 0.0) N = -N;
  float cosi = clamp(-dot(I, N), 0.0, 1.0);
  vec3 col;
  if (uMode == 0) {
    // polished mirror: silver-white metal, Fresnel toward white at grazing angles
    vec3 F0 = vec3(0.96, 0.95, 0.92);
    vec3 F = F0 + (1.0 - F0) * pow(1.0 - cosi, 5.0);
    col = F * env(reflect(I, N));
  } else {
    // clear glass, two interfaces (the body treated locally as a ball), with dispersion
    float F = 0.04 + 0.96 * pow(1.0 - cosi, 5.0);
    vec3 iors = vec3(1.500, 1.515, 1.535);
    vec3 refr;
    for (int c = 0; c < 3; c++) {
      float ior = iors[c];
      vec3 d1 = refract(I, N, 1.0 / ior);
      vec3 N2 = N - 2.0 * dot(N, d1) * d1;          // the exit point's normal, for a ball
      vec3 d2 = refract(d1, -N2, ior);
      if (dot(d2, d2) < 1e-6) d2 = reflect(d1, -N2); // total internal reflection
      refr[c] = env(d2)[c];
    }
    col = mix(refr * vec3(0.96, 0.985, 1.0), env(reflect(I, N)), F);
  }
  outColor = vec4(pow(min(col, vec3(1.0)), vec3(1.0 / 2.2)), uAlpha);
}`;

/** The chase view and the owner-approved push-in to first person (verbatim). */
export const CHASE = { yaw: 0.55, pitch: -0.22, dist: 9, fov: 50 };

const MOVE_SECONDS = 9;
let moveStart = null;
const ease = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
function cameraMove(t) {
  const hold = 2.5;
  const k = ease((t - hold) / (MOVE_SECONDS - hold));
  const kIn = Math.pow(k, 1.6);                 // the push accelerates as it nears the hull
  const d = CHASE.dist * (1 - kIn);
  return {
    yaw: CHASE.yaw * (1 - k) + 0.05 * Math.sin(t * 0.4) * (1 - k),
    // keep a little height until the end, so the camera slides along the hull
    // instead of staring into the dark round stern
    pitch: CHASE.pitch * (1 - k) - 0.28 * Math.sin(Math.PI * Math.min(1, k * 1.15)),
    dist: d,
    fov: CHASE.fov + (72 - CHASE.fov) * k,
    // the hull fades as the camera reaches it, then is gone: first person
    alpha: Math.min(1, Math.max(0, (d - L * 0.3) / (L * 0.9))),
  };
}
function mat4VP(cam, aspect, fovY) {
  // view from basis (right, up, back) and position; then perspective
  const [rx, ry, rz, ux, uy, uz, bx, by, bz] = cam.basis;
  const [px, py, pz] = cam.pos;
  const view = [rx, ux, bx, 0, ry, uy, by, 0, rz, uz, bz, 0,
    -(rx * px + ry * py + rz * pz), -(ux * px + uy * py + uz * pz), -(bx * px + by * py + bz * pz), 1];
  const f = 1 / Math.tan(fovY / 2), n = 0.1, fa = 200;
  const proj = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, (2 * fa * n) / (n - fa), 0];
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) {
    let sum = 0;
    for (let k = 0; k < 4; k += 1) sum += proj[k * 4 + r] * view[c * 4 + k];
    out[c * 4 + r] = sum;
  }
  return out;
}


export { L as SHIP_LENGTH, MOVE_SECONDS, cameraMove, mat4VP, teardrop };

/** Ship drawing for one GL context: the environment it reflects is the style's own sky, re-rendered each frame. */
export function createShip(gl, host, envWidth = 2048) {
  const compile = (type, text) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, text);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, SHIP_VS));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, SHIP_FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  const U = name => gl.getUniformLocation(prog, name);
  const mesh = teardrop();
  // Owner 2026-11-30: 「水滴飞船还是大头朝前吧」 — the round end leads (it was the pointed end). The verbatim mesh is
  // turned 180° about its vertical axis here (x, z → −x, −z for positions and normals); nothing else changes.
  for (const a of [mesh.pos, mesh.nor]) for (let i = 0; i < a.length; i += 3) { a[i] = -a[i]; a[i + 2] = -a[i + 2]; }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const attr = (name, data) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
  };
  attr("aPos", mesh.pos);
  attr("aNor", mesh.nor);
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const env = host.createTarget(envWidth, envWidth / 2);

  /**
   * Draw the hull into `target` ({ fb, width, height }, with a depth attachment) for a camera at yaw/pitch looking at
   * the ship from `dist` metres — the same placement as the test page's draw().
   */
  function draw(target, view, dist, alpha, mode = 0) {
    const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
    const basis = [cy, 0, -sy, sy * sp, cp, cy * sp, sy * cp, -sp, cy * cp];
    const pos = [basis[6] * dist, basis[7] * dist, basis[8] * dist];
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
    gl.viewport(0, 0, target.width, target.height);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    if (alpha < 1) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
    gl.useProgram(prog);
    gl.uniform1f(U("uAlpha"), alpha);
    gl.bindVertexArray(vao);
    gl.uniformMatrix4fv(U("uVP"), false, mat4VP({ basis, pos }, target.width / target.height, view.fovY));
    gl.uniform3fv(U("uCam"), pos);
    gl.uniform1i(U("uMode"), mode);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, env.tex);
    gl.uniform1i(U("uEnv"), 0);
    gl.drawElements(gl.TRIANGLES, mesh.idx.length, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
  }
  return { env, draw };
}
