/**
 * The Space Travel styles (owner 2026-11-28/29: build all seven).
 *
 * THE CONTRACT. A style is a set of draws a host runs for one camera, so the
 * lab (raw WebGL2), the museum chamber and the film's ship cube-faces can all
 * render it unchanged:
 *
 *   sky      GLSL defining `vec3 travelSky(vec3 ro, vec3 rd)` — what a ray
 *            from ro (scene units, ship frame) in direction rd (flight = −Z)
 *            sees. Returns pre-exposure energy; the host tone-maps.
 *   points   optional: per-point attributes and GLSL defining
 *            `bool travelPoint(out vec3 dirShip, out vec3 energy)`; the host
 *            projects the direction and draws a sprite (stars at infinity).
 *   textures optional: [{ name, generate() -> { size, data: Uint8Array } }],
 *            3-D R8 data built on the CPU, bound as sampler3D `name`.
 *   frame(state) -> { exposure, uniforms: { name: [kind, value] }, tables, readout }
 *            computed in JS once per frame from the ride state
 *            { time, phi, tbg, progress, approach, pixelAngle }.
 *            `tables`: { name: { key, width, height, data: Float32Array RGBA } },
 *            float tables computed in JS (geodesic outcomes), bound as
 *            sampler2D `name`; re-uploaded only when `key` changes.
 *
 * Host uniforms every chunk may use: uTime, uPhi (rapidity), uTbg (K),
 * uApproach (0..1, the last second of a door ride), uPixOmega, uExposure,
 * plus `bb(T)` and the relativity helpers from physics.js.
 */
import { cosmicDawn } from "./cosmicDawn.js";
import { cosmicWeb } from "./cosmicWeb.js";
import { lastLight, photonFog } from "./plasma.js";
import { starbow } from "./starbow.js";
import { warp } from "./warp.js";
import { wormhole } from "./wormhole.js";

export const TRAVEL_STYLES = Object.freeze([starbow, photonFog, lastLight, cosmicDawn, cosmicWeb, wormhole, warp]);

export function travelStyle(id) {
  return TRAVEL_STYLES.find(style => style.id === id) ?? null;
}
