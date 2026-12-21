// @ts-check
/** Small pure math helpers shared by physics, camera and animation. */

/** @param {number} v @param {number} a @param {number} b */
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** @param {number} a @param {number} b @param {number} t */
export const lerp = (a, b, t) => a + (b - a) * t;

/** Move `v` toward `target` by at most `delta`. */
export function approach(v, target, delta) {
  return v < target ? Math.min(v + delta, target) : Math.max(v - delta, target);
}

/** Wrap an angle to [-PI, PI]. */
export function wrapAngle(a) {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

/** Interpolate angles along the shortest arc. */
export const lerpAngle = (a, b, t) => a + wrapAngle(b - a) * t;

/** Frame-rate independent smoothing factor for exponential damping. */
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

/** @typedef {{x:number, y:number, z:number, angle:number, prev?: {x:number, y:number, z:number, angle:number}}} PoseBody */

/** Remember where a body was before this logic step (for render interpolation). @param {PoseBody} b */
export function keepPrev(b) {
  const p = b.prev ?? (b.prev = { x: 0, y: 0, z: 0, angle: 0 });
  p.x = b.x; p.y = b.y; p.z = b.z; p.angle = b.angle;
}

/**
 * Where to draw a body between its last two logic steps: logic runs at 60 Hz, the screen may refresh faster,
 * and drawing only the latest step makes movement stutter. Far jumps (teleports) snap.
 * @param {PoseBody} b @param {number} t 0 = previous step … 1 = latest
 * @param {{x:number, y:number, z:number, angle:number}} out
 */
export function drawPose(b, t, out) {
  const p = b.prev;
  if (!p || Math.abs(b.x - p.x) + Math.abs(b.z - p.z) > 5) { out.x = b.x; out.y = b.y; out.z = b.z; out.angle = b.angle; return out; }
  out.x = lerp(p.x, b.x, t); out.y = lerp(p.y, b.y, t); out.z = lerp(p.z, b.z, t); out.angle = lerpAngle(p.angle, b.angle, t);
  return out;
}
