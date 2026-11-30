/**
 * The film's ship, tested where it has to work: a plain teardrop flying
 * POINTED END FIRST (owner 2026-11-29: if the source is unclear, the point
 * leads — and a sharp nose meets interstellar gas with the least area at
 * near light speed), in a mirror finish or in clear glass, inside every Space
 * Travel style. The hull reflects / refracts the style's REAL sky as seen
 * from the ship (an equirectangular environment re-rendered each frame,
 * starbow's point stars included), not a stock skybox.
 */
import { createLabHost } from "./host.js";
import { TRAVEL_STYLES } from "../styles/index.js";

const $ = id => document.getElementById(id);
const stage = $("stage");
const canvas = $("view");
const hud = $("hud");

const host = createLabHost(canvas);
const gl = host.gl;

// ---------- the teardrop ----------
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

function compile(type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
  return sh;
}
const shipProg = gl.createProgram();
gl.attachShader(shipProg, compile(gl.VERTEX_SHADER, SHIP_VS));
gl.attachShader(shipProg, compile(gl.FRAGMENT_SHADER, SHIP_FS));
gl.linkProgram(shipProg);
const U = name => gl.getUniformLocation(shipProg, name);
const mesh = teardrop();
const shipVao = gl.createVertexArray();
gl.bindVertexArray(shipVao);
const pb = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, pb);
gl.bufferData(gl.ARRAY_BUFFER, mesh.pos, gl.STATIC_DRAW);
gl.enableVertexAttribArray(gl.getAttribLocation(shipProg, "aPos"));
gl.vertexAttribPointer(gl.getAttribLocation(shipProg, "aPos"), 3, gl.FLOAT, false, 0, 0);
const nb = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, nb);
gl.bufferData(gl.ARRAY_BUFFER, mesh.nor, gl.STATIC_DRAW);
gl.enableVertexAttribArray(gl.getAttribLocation(shipProg, "aNor"));
gl.vertexAttribPointer(gl.getAttribLocation(shipProg, "aNor"), 3, gl.FLOAT, false, 0, 0);
const ib = gl.createBuffer();
gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.STATIC_DRAW);
gl.bindVertexArray(null);

const envTarget = host.createTarget(1024, 512);

// ---------- scenes: every style, plus the two dark tests ----------
const SCENES = [
  ...TRAVEL_STYLES.map(s => ({ id: s.id, label: `${s.number} ${s.titleZh}`, style: s, state: { ...s.defaults, progress: 0.3 } })),
  { id: "jump", label: "时间跃迁 γ≈1500", style: TRAVEL_STYLES[0], state: { phi: 8, tbg: 2.725 } },
  { id: "dark", label: "几乎全黑（静止星空）", style: TRAVEL_STYLES[0], state: { phi: 0, tbg: 2.725, galaxy: false } },
];
let scene = SCENES[0];
let mode = 0;
const view = { yaw: 0.55, pitch: -0.22, fovY: (50 * Math.PI) / 180, ribs: false, dpr: 1 };
const CHASE = { yaw: 0.55, pitch: -0.22, dist: 9, fov: 50 };
let dist = CHASE.dist;
let shipVisible = true;
let shipAlpha = 1;

/**
 * The film's camera grammar (owner 2026-11-29): hold the third-person chase
 * for a while, then push in while rotating round to look straight ahead,
 * and arrive in first person — the view the travel chamber shows.
 */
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
let time = 0, playing = true, last = performance.now();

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

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, navigator.maxTouchPoints > 0 ? 1 : 2);
  const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  view.dpr = dpr;
}

function draw() {
  resize();
  if (moveStart !== null) {
    const m = cameraMove(time - moveStart);
    view.yaw = m.yaw; view.pitch = m.pitch; dist = m.dist; view.fovY = (m.fov * Math.PI) / 180; shipAlpha = m.alpha; shipVisible = m.alpha > 0.002;
    if (time - moveStart > MOVE_SECONDS + 3) moveStart = null; // stays in first person
  }
  const state = { time, phi: scene.state.phi, tbg: scene.state.tbg, progress: scene.state.progress ?? 0, galaxy: scene.state.galaxy };
  // 1. the environment the hull sees
  host.renderEquirect(scene.style, state, envTarget);
  // 2. the sky behind the ship, from the camera's direction
  host.render(scene.style, state, view);
  // 3. the ship
  const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
  const basis = [cy, 0, -sy, sy * sp, cp, cy * sp, sy * cp, -sp, cy * cp];
  const pos = [basis[6] * dist, basis[7] * dist, basis[8] * dist];
  gl.viewport(0, 0, canvas.width, canvas.height);
  if (!shipVisible) {
    hud.textContent = `${scene.label} · 第一人称`;
    return;
  }
  gl.enable(gl.DEPTH_TEST);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  if (shipAlpha < 1) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }
  gl.useProgram(shipProg);
  gl.uniform1f(U("uAlpha"), shipAlpha);
  gl.bindVertexArray(shipVao);
  gl.uniformMatrix4fv(U("uVP"), false, mat4VP({ basis, pos }, canvas.width / canvas.height, view.fovY));
  gl.uniform3fv(U("uCam"), pos);
  gl.uniform1i(U("uMode"), mode);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, envTarget.tex);
  gl.uniform1i(U("uEnv"), 0);
  gl.drawElements(gl.TRIANGLES, mesh.idx.length, gl.UNSIGNED_INT, 0);
  gl.bindVertexArray(null);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  hud.textContent = `${scene.label} · ${mode === 0 ? "镜面" : "透明玻璃"}`;
}

function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (playing) time += dt;
  draw();
  requestAnimationFrame(tick);
}

const sceneBox = $("scenes");
for (const s of SCENES) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = s.label;
  b.addEventListener("click", () => { scene = s; for (const x of sceneBox.children) x.setAttribute("aria-pressed", String(x === b)); });
  if (s === scene) b.setAttribute("aria-pressed", "true");
  sceneBox.append(b);
}
$("mirror").addEventListener("click", () => { mode = 0; $("mirror").setAttribute("aria-pressed", "true"); $("glass").setAttribute("aria-pressed", "false"); });
$("glass").addEventListener("click", () => { mode = 1; $("glass").setAttribute("aria-pressed", "true"); $("mirror").setAttribute("aria-pressed", "false"); });
$("move").addEventListener("click", () => { moveStart = time; playing = true; });
$("chase").addEventListener("click", () => {
  moveStart = null; view.yaw = CHASE.yaw; view.pitch = CHASE.pitch; dist = CHASE.dist; view.fovY = (CHASE.fov * Math.PI) / 180; shipVisible = true; shipAlpha = 1;
});

let drag = null;
stage.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch }; stage.setPointerCapture(e.pointerId); });
stage.addEventListener("pointermove", e => {
  if (!drag) return;
  const k = 2.2 / stage.clientHeight;
  view.yaw = drag.yaw + (e.clientX - drag.x) * k;
  view.pitch = Math.max(-1.4, Math.min(1.4, drag.pitch + (e.clientY - drag.y) * k));
});
const end = () => { drag = null; };
stage.addEventListener("pointerup", end);
stage.addEventListener("pointercancel", end);

requestAnimationFrame(tick);

window.__ship = {
  scenes: SCENES.map(s => s.id),
  set({ scene: id, mode: m, yaw, pitch, time: t, move } = {}) {
    if (id) scene = SCENES.find(s => s.id === id) ?? scene;
    if (m != null) mode = m;
    if (yaw != null) view.yaw = yaw;
    if (pitch != null) view.pitch = pitch;
    if (t != null) time = t;
    // `move`: seconds into the camera move (QA), or null to return to the chase view
    if (move !== undefined) {
      if (move === null) { moveStart = null; view.yaw = CHASE.yaw; view.pitch = CHASE.pitch; dist = CHASE.dist; view.fovY = (CHASE.fov * Math.PI) / 180; shipVisible = true; shipAlpha = 1; }
      else moveStart = time - move;
    }
    playing = false;
  },
  snap(q = 0.85) { draw(); return canvas.toDataURL("image/jpeg", q); },
};
