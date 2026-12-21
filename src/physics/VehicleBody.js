// @ts-check
import { approach, clamp } from '../core/math.js';
import { WATER } from './Water.js';

/**
 * Arcade car model in the ground plane. Velocity is split into forward and lateral parts each step;
 * the lateral part is damped by "grip", and the handbrake lowers grip so the car drifts.
 * Pure logic: no three.js.
 */

/** @typedef {import('./Colliders.js').Colliders} Colliders */
/** @typedef {import('../core/EventBus.js').EventBus} EventBus */
/** @typedef {import('../data/vehicles.js').VehicleSpec} VehicleSpec */

const GRAVITY = 20;
/** Fastest climb a jump kicker passes on as upward speed (m/s). */
const LAUNCH_MAX = 9;
/** Top-speed multiplier per surface. */
const SURFACE_SPEED = { road: 1, apron: 1, sidewalk: 0.85, plaza: 0.8, grass: 0.55, field: 0.6, sand: 0.42, salt: 0.95, dirt: 0.7, seabed: 0.3, snow: 0.6, ice: 0.95, mud: 0.35 };
/** Grip multiplier per surface (salt flats are an ice rink). */
const SURFACE_GRIP = { salt: 0.35, sand: 0.75, dirt: 0.85, seabed: 0.6, field: 0.85, snow: 0.45, ice: 0.1, mud: 0.6 };
/** Share of gravity that pulls a car back down a slope (arcade: hills slow you, they don't stop you). */
const SLOPE_PULL = 6.5;
/** Grip multiplier while driving through spilled amba (set by weapons). */
const SLICK_GRIP = 0.25;

export class VehicleBody {
  /** @param {VehicleSpec} spec */
  constructor(spec, x = 0, z = 0, angle = 0) {
    this.spec = spec;
    this.x = x; this.z = z; this.y = 0; this.vy = 0;
    this.angle = angle;
    this.vx = 0; this.vz = 0;
    this.health = spec.maxHealth;
    /** Controls (set by the driver each step). */
    this.throttle = 0; this.steer = 0; this.handbrake = false;
    this.occupied = false;
    /** Read-only outputs for visuals. */
    this.steerSmooth = 0; this.yawRate = 0; this.accel = 0; this.braking = false; this.bump = 0;
    /** Water under the car (m) and whether the engine has drowned. */
    this.waterDepth = 0; this.stalled = false;
    /** Seconds left of an amba-slicked tire. */
    this.slickT = 0;
    /** Current uphill grade (m per m, + = climbing). */
    this.grade = 0;
  }

  get forwardSpeed() { return this.vx * Math.cos(this.angle) + this.vz * Math.sin(this.angle); }
  get lateralSpeed() { return -this.vx * Math.sin(this.angle) + this.vz * Math.cos(this.angle); }
  get alive() { return this.health > 0; }

  /** Circles along the body: front and rear (a long body, the bus, gets more, from bumper to bumper). */
  circles() {
    const fx = Math.cos(this.angle), fz = Math.sin(this.angle), L = this.spec.length, r = this.spec.width / 2;
    if (L / this.spec.width < 3.2) {
      const o = L * 0.27;
      return [
        { x: this.x + fx * o, z: this.z + fz * o, r },
        { x: this.x - fx * o, z: this.z - fz * o, r },
      ];
    }
    const n = Math.ceil(L / (this.spec.width * 1.5)), span = L / 2 - r, out = [];
    for (let i = 0; i < n; i++) { const o = -span + (2 * span * i) / (n - 1); out.push({ x: this.x + fx * o, z: this.z + fz * o, r }); }
    return out;
  }

  /** @param {number} dt @param {Colliders} world @param {EventBus} [bus] */
  step(dt, world, bus) {
    const s = this.spec;
    const fx = Math.cos(this.angle), fz = Math.sin(this.angle);
    let fwd = this.vx * fx + this.vz * fz;
    let lat = -this.vx * fz + this.vz * fx;
    const fwdBefore = fwd;
    const surface = world.surfaceAt(this.x, this.z, this.y);
    const depth = (this.waterDepth = world.waterDepth ? world.waterDepth(this.x, this.z, this.y) : 0);
    let surf = s.surfaceSpeed?.[surface] ?? SURFACE_SPEED[surface] ?? 1;
    if (s.floats) surf = depth > WATER.float ? 1 : s.landSpeed ?? 0.06;     // a kayak on dry land
    else if (depth > WATER.wade) surf *= 0.55;
    this.stalled = !s.floats && depth > WATER.stall;
    this.steerSmooth = approach(this.steerSmooth, this.steer, s.steerSpeed * dt);

    if (!this.occupied) {
      fwd = approach(fwd, 0, s.parkedFriction * dt);
      lat = approach(lat, 0, s.parkedFriction * dt);
      this.yawRate = 0;
      this.braking = false;
    } else {
      const thr = this.alive && !this.stalled ? this.throttle : 0;
      const maxF = s.maxSpeed * surf, maxR = s.maxReverse * surf;
      if (thr > 0 && fwd < maxF) fwd = Math.min(fwd + s.accel * thr * dt, Math.max(fwd, maxF)); // no pushing past the surface's top speed
      else if (thr < 0) fwd -= (fwd > 1 ? s.brake : s.reverseAccel) * -thr * dt;
      else fwd = approach(fwd, 0, s.rolling * dt);
      if (this.handbrake) fwd = approach(fwd, 0, s.handbrakeDecel * dt);
      fwd -= fwd * s.drag * dt;
      if (this.stalled) fwd = approach(fwd, 0, 6 * dt);
      if (world.terrain) {
        this.grade = (world.groundHeight(this.x + fx, this.z + fz) - world.groundHeight(this.x - fx, this.z - fz)) / 2;
        if (Math.abs(this.grade) < 1.2) fwd -= SLOPE_PULL * this.grade * dt;
      }

      if (fwd > maxF) fwd = approach(fwd, maxF, s.brake * 0.6 * dt);
      if (fwd < -maxR) fwd = approach(fwd, -maxR, s.brake * 0.6 * dt);

      const speedRatio = clamp(Math.abs(fwd) / s.maxSpeed, 0, 1);
      const authority = clamp(Math.abs(fwd) / s.steerFullSpeed, 0, 1) * (1 - 0.45 * speedRatio);
      this.yawRate = this.steerSmooth * s.turnRate * authority * Math.sign(fwd) * (this.handbrake ? s.handbrakeTurnBoost : 1);
      this.angle += this.yawRate * dt;
      this.braking = (thr < 0 && fwd > 1) || this.handbrake;
    }

    const sg = (s.surfaceGrip?.[surface] ?? SURFACE_GRIP[surface] ?? 1) * (this.slickT > 0 ? SLICK_GRIP : 1);
    this.slickT = Math.max(0, this.slickT - dt);
    const grip = (this.handbrake ? s.driftGrip : s.grip * (surf < 0.7 && !s.floats ? 0.7 : 1)) * sg;
    lat *= Math.exp(-grip * dt);
    this.accel = (fwd - fwdBefore) / dt;

    // Recompose with the pre-turn axes: the car's heading leads its velocity, which is what makes it slide.
    this.vx = fwd * fx - lat * fz;
    this.vz = fwd * fz + lat * fx;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.#collide(world, bus);
    this.#vertical(dt, world);
  }

  /** @param {Colliders} world @param {EventBus} [bus] */
  #collide(world, bus) {
    const s = this.spec;
    let worst = 0;
    for (const c of this.circles()) {
      const res = world.resolveCircle(c.x, c.z, c.r, this.y, 'vehicle');
      if (!res.hit) continue;
      this.x += res.x - c.x;
      this.z += res.z - c.z;
      const vn = this.vx * res.nx + this.vz * res.nz;
      if (vn < 0) {
        this.vx -= (1 + s.restitution) * vn * res.nx;
        this.vz -= (1 + s.restitution) * vn * res.nz;
        this.vx *= 0.9; this.vz *= 0.9;
        worst = Math.max(worst, -vn);
      }
    }
    if (worst > 0) this.applyImpact(worst, bus);
  }

  /** @param {number} dt @param {Colliders} world */
  #vertical(dt, world) {
    let g = world.groundHeight(this.x, this.z, this.y);
    if (this.spec.floats && this.waterDepth > 0) g += this.waterDepth - 0.08; // ride on the surface
    if (g > this.y + 0.01 && g - this.y <= this.spec.maxStep) {
      // Up a jump kicker the car keeps its climb, so it flies off the end; anywhere else the step is absorbed.
      const kicker = world.padAt?.(this.x, this.z, this.y)?.launch;
      this.bump = kicker ? this.bump : Math.min(1, this.bump + (g - this.y) * 5);
      this.vy = kicker ? Math.min(LAUNCH_MAX, (g - this.y) / dt) : 0;
      this.y = g;
    } else {
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= g) { this.y = g; this.vy = 0; }
    }
    this.bump = approach(this.bump, 0, 3 * dt);
  }

  /** Damage from an impact speed (m/s along the contact normal). @param {number} impact @param {EventBus} [bus] */
  applyImpact(impact, bus) {
    const s = this.spec;
    if (impact <= s.damageThreshold) return;
    const before = this.health;
    this.health = Math.max(0, this.health - (impact - s.damageThreshold) * s.damageScale);
    bus?.emit('vehicle:crash', { body: this, impact });
    if (before > 0 && this.health === 0) bus?.emit('vehicle:destroyed', { body: this });
  }

  /** Put the car back on its spawn, fully repaired. */
  reset(x, z, angle) {
    this.x = x; this.z = z; this.angle = angle; this.y = 0;
    this.vx = this.vz = this.vy = 0;
    this.health = this.spec.maxHealth;
    this.steerSmooth = 0;
  }
}

/**
 * Push a round entity (player) out of a vehicle's two circles.
 * @param {{x:number, z:number, radius:number}} ent @param {VehicleBody} car
 */
export function pushOutOfVehicle(ent, car) {
  let pushed = false;
  for (const c of car.circles()) {
    const dx = ent.x - c.x, dz = ent.z - c.z, d = Math.hypot(dx, dz), min = c.r + ent.radius;
    if (!(d < min)) continue; // also skips NaN
    const nx = d > 1e-6 ? dx / d : -Math.sin(car.angle), nz = d > 1e-6 ? dz / d : Math.cos(car.angle);
    ent.x += nx * (min - d);
    ent.z += nz * (min - d);
    pushed = true;
  }
  return pushed;
}
