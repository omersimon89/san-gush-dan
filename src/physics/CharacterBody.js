// @ts-check
import { approach, damp, lerpAngle } from '../core/math.js';
import { WATER } from './Water.js';

/**
 * On-foot movement: walk/sprint with acceleration, jumping, gravity, stepping up/down curbs.
 * Pure logic: no three.js.
 */

/** @typedef {import('./Colliders.js').Colliders} Colliders */
/** @typedef {{walkSpeed:number, sprintSpeed:number, accel:number, airAccel:number, turnRate:number, jumpSpeed:number, radius:number, stepDown:number}} MoveSpec */

const GRAVITY = 20;
/** On ice you keep sliding: acceleration is cut to this share. */
const ICE_ACCEL = 0.12;

export class CharacterBody {
  /** @param {MoveSpec} spec */
  constructor(spec, x = 0, z = 0, angle = 0) {
    this.spec = spec;
    this.x = x; this.z = z; this.y = 0;
    this.vx = 0; this.vz = 0; this.vy = 0;
    this.angle = angle;
    this.radius = spec.radius;
    this.grounded = true;
    this.speed = 0;
    /** Water around the legs (m). Deep water: wade slowly, then float. */
    this.waterDepth = 0;
    /** Floating on your back (the Dead Sea won't let you swim). */
    this.floatingBack = false;
    /** Slowed (amba in the eyes, mud) for this many seconds. */
    this.slowT = 0;
  }

  /**
   * @param {number} dt
   * @param {{x:number, z:number}} move world-space wish direction, length 0..1
   * @param {boolean} sprint @param {boolean} jump @param {Colliders} world
   * @param {number} [speedMul] e.g. Hezi's Flight Mode
   */
  step(dt, move, sprint, jump, world, speedMul = 1) {
    const s = this.spec;
    const len = Math.hypot(move.x, move.z);
    const moving = len > 0.01;
    const wet = this.waterDepth;
    if (wet > WATER.wade) speedMul *= wet > WATER.swim - 0.2 ? 0.45 : 0.65;
    if (this.slowT > 0) { speedMul *= 0.45; this.slowT -= dt; }
    const icy = this.grounded && world.surfaceAt?.(this.x, this.z) === 'ice';
    const target = moving ? (sprint ? s.sprintSpeed : s.walkSpeed) * Math.min(1, len) * speedMul : 0;
    const dx = moving ? move.x / len : 0, dz = moving ? move.z / len : 0;
    const a = (this.grounded ? s.accel : s.airAccel) * dt * (icy ? ICE_ACCEL : 1);
    this.vx = approach(this.vx, dx * target, a);
    this.vz = approach(this.vz, dz * target, a);
    if (moving) this.angle = lerpAngle(this.angle, Math.atan2(dz, dx), damp(s.turnRate, dt));

    if (jump && this.grounded) { this.vy = s.jumpSpeed; this.grounded = false; }

    const x0 = this.x, z0 = this.z;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    const r = world.resolveCircle(this.x, this.z, this.radius, this.y);
    this.x = r.x; this.z = r.z;
    // What actually happened on the ground: a wall eats the part of the velocity that pushes into it
    // (you slide along it, you don't keep "running" into it).
    const mx = (this.x - x0) / dt, mz = (this.z - z0) / dt;
    if (r.hit) { this.vx = mx; this.vz = mz; }

    const floor = world.groundHeight(this.x, this.z, this.y);
    this.waterDepth = world.waterDepth ? world.waterDepth(this.x, this.z, this.y) : 0;
    const body = world.water?.bodyAt?.(this.x, this.z);
    this.floatingBack = !!body?.salty && this.waterDepth > WATER.swim - 0.2;
    // Float instead of walking on the bottom; salty water holds you up higher, lying on your back.
    const g = Math.max(floor, floor + this.waterDepth - (this.floatingBack ? 0.35 : WATER.swim));
    this.vy -= GRAVITY * dt;
    this.y += this.vy * dt;
    if (this.y <= g) { this.y = g; this.vy = 0; this.grounded = true; }
    else if (this.grounded && this.vy <= 0 && this.y - g < s.stepDown) { this.y = g; this.vy = 0; }
    else this.grounded = false;

    // Ground speed actually covered this step: the walk / run clips play at this rate, so the feet match the ground.
    this.speed = Math.hypot(mx, mz);
  }

  /** Teleport and stop. */
  place(x, z, angle) {
    this.x = x; this.z = z; this.angle = angle;
    this.vx = this.vz = this.vy = 0;
  }
}
