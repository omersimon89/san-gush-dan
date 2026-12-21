// @ts-check
/**
 * PURE ballistics for weapons: aim assist, instant bullets against walls, and flying shots
 * (rockets, amba blobs, shakshuka cans) that stop at walls or the ground. No three.
 */

/** @typedef {{x:number, y:number, z:number, r:number, h?:number}} Target  a vertical cylinder (h tall from y) */

/**
 * The target closest to the aim line within `cone` radians and `range` meters.
 * @template {Target} T @param {{x:number,y:number,z:number}} o @param {{x:number,y:number,z:number}} dir unit
 * @param {T[]} targets @param {number} cone @param {number} range @param {(t:T) => boolean} [visible]
 * @returns {{t:T, d:number} | null}
 */
export function aimAssist(o, dir, targets, cone, range, visible = () => true) {
  let best = null, bestScore = Infinity;
  const hd = Math.hypot(dir.x, dir.z) || 1;
  for (const t of targets) {
    const dx = t.x - o.x, dz = t.z - o.z, d = Math.hypot(dx, dz);
    if (!(d < range) || d < 0.3) continue;
    // Horizontal angle only (third-person aiming is mostly about direction), widened for close or fat targets.
    const cos = (dx * dir.x + dz * dir.z) / (d * hd);
    const ang = Math.acos(Math.max(-1, Math.min(1, cos))) - Math.atan2(t.r, d);
    if (ang > cone) continue;
    // Too far above or below the aim line at that distance?
    const aimY = o.y + (dir.y / hd) * d, top = t.y + (t.h ?? 1.8);
    if (aimY < t.y - 1.5 - d * 0.08 || aimY > top + 1.5 + d * 0.08) continue;
    const score = Math.max(0, ang) * 40 + d;
    if (score < bestScore && visible(t)) { best = { t, d }; bestScore = score; }
  }
  return best;
}

/**
 * Where a bullet from `o` along unit `dir` stops: at `range`, a wall, or the ground.
 * @param {any} colliders @returns {{x:number, y:number, z:number, f:number, wall:boolean}}
 */
export function bulletEnd(colliders, o, dir, range) {
  const ex = o.x + dir.x * range, ey = o.y + dir.y * range, ez = o.z + dir.z * range;
  let f = colliders.segmentClearFraction(o.x, o.y, o.z, ex, ey, ez);
  // The ground: march along until we go under it.
  const steps = 24;
  for (let k = 1; k <= steps; k++) {
    const u = (k / steps) * f;
    const x = o.x + dir.x * range * u, y = o.y + dir.y * range * u, z = o.z + dir.z * range * u;
    if (y < colliders.groundHeight(x, z, y)) { f = Math.min(f, u); break; }
  }
  return { x: o.x + dir.x * range * f, y: o.y + dir.y * range * f, z: o.z + dir.z * range * f, f, wall: f < 1 };
}

/** A flying shot: straight (gravity 0) or lobbed. */
export class Flyer {
  /** @param {number} x @param {number} y @param {number} z @param {number} vx @param {number} vy @param {number} vz @param {number} gravity @param {number} life */
  constructor(x, y, z, vx, vy, vz, gravity, life) {
    this.x = x; this.y = y; this.z = z;
    this.vx = vx; this.vy = vy; this.vz = vz;
    this.gravity = gravity; this.life = life;
    this.alive = true; this.age = 0;
    /** @type {null | 'wall' | 'ground' | 'target' | 'timeout'} */
    this.stop = null;
  }

  /** Move one step; stops (alive = false) at a wall, the ground or the end of its life. @param {number} dt @param {any} colliders */
  step(dt, colliders) {
    if (!this.alive) return;
    this.age += dt;
    this.vy -= this.gravity * dt;
    const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt, nz = this.z + this.vz * dt;
    const f = colliders.segmentClearFraction(this.x, this.y, this.z, nx, ny, nz);
    if (f < 1) {
      this.x += (nx - this.x) * f * 0.95; this.y += (ny - this.y) * f * 0.95; this.z += (nz - this.z) * f * 0.95;
      return this.#end('wall');
    }
    this.x = nx; this.y = ny; this.z = nz;
    const g = colliders.groundHeight(this.x, this.z, this.y);
    const wl = colliders.water?.levelAt?.(this.x, this.z);
    const floor = wl !== undefined && wl !== null && Number.isFinite(wl) ? Math.max(g, wl) : g;
    if (this.y <= floor) { this.y = floor; return this.#end('ground'); }
    if (this.age >= this.life) this.#end('timeout');
  }

  /** @param {'wall'|'ground'|'target'|'timeout'} why */
  #end(why) { this.alive = false; this.stop = why; }

  /** Hit a target (the weapon system decides). */
  hitTarget() { this.#end('target'); }
}
