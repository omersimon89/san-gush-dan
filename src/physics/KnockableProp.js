// @ts-check
/**
 * A light prop (traffic cone) that cars and people can send flying. Sits still until hit.
 * Pure logic: no three.js.
 */

/** @typedef {import('./Colliders.js').Colliders} Colliders */

const GRAVITY = 20;

export class KnockableProp {
  constructor(x, z, y = 0, radius = 0.22) {
    this.x = x; this.z = z; this.y = y;
    this.vx = 0; this.vz = 0; this.vy = 0;
    this.radius = radius;
    this.resting = true;
    /** Tumble state for visuals: tipped over or standing, spin around the vertical axis. */
    this.tip = 0; this.tipRate = 0; this.yaw = 0; this.yawRate = 0;
    this.knocked = false;
  }

  /** Hit by something moving at (vx, vz). @param {number} vx @param {number} vz */
  kick(vx, vz) {
    const speed = Math.hypot(vx, vz);
    this.vx = vx * 1.15 + (Math.random() - 0.5) * 2;
    this.vz = vz * 1.15 + (Math.random() - 0.5) * 2;
    this.vy = 2 + speed * 0.18;
    this.tipRate = 6 + Math.random() * 6;
    this.yawRate = (Math.random() - 0.5) * 12;
    this.resting = false;
    this.knocked = true;
  }

  /** @param {number} dt @param {Colliders} world */
  step(dt, world) {
    if (this.resting) return;
    this.vy -= GRAVITY * dt;
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    this.tip += this.tipRate * dt;
    this.yaw += this.yawRate * dt;
    const r = world.resolveCircle(this.x, this.z, this.radius, this.y);
    if (r.hit) {
      this.x = r.x; this.z = r.z;
      const vn = this.vx * r.nx + this.vz * r.nz;
      if (vn < 0) { this.vx -= 1.4 * vn * r.nx; this.vz -= 1.4 * vn * r.nz; }
    }
    const g = world.groundHeight(this.x, this.z, this.y);
    if (this.y <= g) {
      this.y = g;
      if (this.vy < 0) this.vy = -this.vy * 0.3;
      this.vx *= 0.75; this.vz *= 0.75;
      this.tipRate *= 0.6; this.yawRate *= 0.6;
      if (Math.abs(this.vy) < 1 && Math.hypot(this.vx, this.vz) < 0.6) {
        this.resting = true;
        this.vx = this.vz = this.vy = 0;
        this.tip = Math.PI / 2; // a kicked cone lies on its side
      }
    }
  }
}
