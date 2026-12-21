// @ts-check
/**
 * A thrown object (white plastic chair) flying in 3D: gravity, bounces off walls and the ground,
 * then lies there for a while. Pure logic: no three.js.
 */

/** @typedef {import('./Colliders.js').Colliders} Colliders */

const GRAVITY = 20;
const CONFIG = { radius: 0.3, restLife: 15, wallBounce: 0.55, groundBounce: 0.35, groundFriction: 0.7, dangerSpeed: 5 };

export class Projectile {
  /** @param {any} owner who threw it (never hit by it in the first moments) */
  constructor(x, y, z, vx, vy, vz, owner = null) {
    this.x = x; this.y = y; this.z = z;
    this.vx = vx; this.vy = vy; this.vz = vz;
    this.owner = owner;
    this.age = 0;
    this.resting = false;
    this.restTime = 0;
    this.alive = true;
    this.bounces = 0;
    /** @type {Set<any>} targets already hit, so one chair hits each thing once */
    this.hits = new Set();
  }

  get speed() { return Math.hypot(this.vx, this.vy, this.vz); }

  /** Fast enough to hurt something. */
  get dangerous() { return !this.resting && this.speed > CONFIG.dangerSpeed; }

  /** @param {number} dt @param {Colliders} world */
  step(dt, world) {
    if (!this.alive) return;
    if (this.resting) {
      this.restTime += dt;
      if (this.restTime > CONFIG.restLife) this.alive = false;
      return;
    }
    this.age += dt;
    this.vy -= GRAVITY * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;

    const r = world.resolveCircle(this.x, this.z, CONFIG.radius, this.y);
    if (r.hit) {
      this.x = r.x; this.z = r.z;
      const vn = this.vx * r.nx + this.vz * r.nz;
      if (vn < 0) {
        this.vx -= (1 + CONFIG.wallBounce) * vn * r.nx;
        this.vz -= (1 + CONFIG.wallBounce) * vn * r.nz;
        this.vx *= 0.7; this.vz *= 0.7;
        this.bounces++;
      }
    }
    const g = world.groundHeight(this.x, this.z, this.y) + CONFIG.radius * 0.5;
    if (this.y < g) {
      this.y = g;
      if (this.vy < 0) this.vy = -this.vy * CONFIG.groundBounce;
      this.vx *= CONFIG.groundFriction; this.vz *= CONFIG.groundFriction;
      this.bounces++;
      if (Math.abs(this.vy) < 1.2 && Math.hypot(this.vx, this.vz) < 1) {
        this.resting = true;
        this.vx = this.vy = this.vz = 0;
      }
    }
  }

  /** Lose most energy after hitting a target. */
  deflect() {
    this.vx *= -0.25; this.vz *= -0.25; this.vy = Math.max(this.vy, 2);
  }
}
