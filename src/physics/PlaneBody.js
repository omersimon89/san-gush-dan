// @ts-check
import { clamp, approach, wrapAngle } from '../core/math.js';

/**
 * Arcade airplane (pure). Taxi on the ground, take off past the stall speed with the nose up, fly with
 * pitch / bank / throttle, and land again: touching down gently (slow sink, wings level, nose not down) is a
 * landing; anything else is a crash that costs health. Banking turns the plane; it rolls back level on its own.
 * Buildings, hills and water are solid; the map edge turns you back; there's a ceiling.
 *
 * Controls (set each step): throttleIn −1..1 (S / W), pitchIn −1..1 (+ = nose up), rollIn −1..1 (+ = bank right;
 * steers the nose wheel on the ground), brake.
 *
 * @typedef {{id:string, length:number, span:number, width:number, maxHealth:number, vStall:number, vFull:number, vMax:number,
 *   thrust:number, drag:number, rollFriction:number, brake:number, throttleRate:number, pitchRate:number, rollRate:number,
 *   turnRate:number, taxiTurn:number, maxPitch:number, maxRoll:number, ceiling:number, landSink:number, crashDamage:number,
 *   rotate:number, sinkMax:number}} PlaneSpec
 */
const G = 9.8;
const CONFIG = { edgeMargin: 60, turnBack: 0.9, groundClear: 0.05, levelRate: 1.4, stallDrop: 0.7, damageBuildingMul: 1.5, groundEffect: 5 };

export class PlaneBody {
  /** @param {PlaneSpec} spec */
  constructor(spec, x = 0, z = 0, angle = 0) {
    this.spec = spec;
    this.x = x; this.z = z; this.y = 0; this.vy = 0;
    this.angle = angle; this.pitch = 0; this.roll = 0;
    this.speed = 0; this.throttle = 0; this.sink = 0;
    this.health = spec.maxHealth;
    this.onGround = true;
    this.throttleIn = 0; this.pitchIn = 0; this.rollIn = 0; this.brake = false;
    this.occupied = false;
    /** Outputs. */
    this.vx = 0; this.vz = 0; this.stalled = false; this.lastEvent = ''; this.groundY = 0;
  }

  get forwardSpeed() { return this.speed; }
  get alive() { return this.health > 0; }
  /** Height above the ground under it. */
  altitude(world) { return this.y - world.groundHeight(this.x, this.z); }

  /** One circle at the fuselage (cars and people bump into it on the ground). */
  circles() { return [{ x: this.x, z: this.z, r: this.spec.width / 2 }]; }

  /** 0..1: how much the control surfaces bite (none when parked). */
  get authority() { const s = this.spec; return clamp((this.speed - s.vStall * 0.4) / (s.vFull - s.vStall * 0.4), 0, 1); }
  /** Lift ÷ weight in level flight at this speed. */
  get liftRatio() { return Math.min(1.3, (this.speed / this.spec.vStall) ** 2); }

  /** @param {number} dt @param {import('./Colliders.js').Colliders} world @param {any} [bus] */
  step(dt, world, bus) {
    const s = this.spec;
    this.lastEvent = '';
    const live = this.alive;
    this.throttle = clamp(this.throttle + (live ? this.throttleIn : -1) * s.throttleRate * dt, 0, 1);
    const ground = world.groundHeight(this.x, this.z);
    const drag = s.drag * this.speed * this.speed;
    if (this.onGround) this.#taxi(dt, ground, drag);
    else this.#fly(dt, drag);

    // Move along the nose.
    const hs = this.speed * Math.cos(this.pitch);
    this.vx = Math.cos(this.angle) * hs; this.vz = Math.sin(this.angle) * hs;
    this.x += this.vx * dt; this.z += this.vz * dt;
    if (!this.onGround) this.y += this.vy * dt;
    this.#limits(dt, world);
    this.#contacts(world, bus);
  }

  #taxi(dt, ground, drag) {
    const s = this.spec;
    this.y = ground; this.vy = 0; this.sink = 0;
    this.roll = approach(this.roll, 0, 2 * dt);
    const roll = this.speed > 0.5 ? s.rollFriction : 0;
    const brake = this.brake ? s.brake : 0;
    this.speed = Math.max(0, this.speed + (this.throttle * s.thrust - drag - roll - brake) * dt);
    // Nose wheel: sharp at walking pace, gentle at takeoff speed.
    const turn = s.taxiTurn * clamp(this.speed / 6, 0, 1) / (1 + this.speed / 12);
    this.angle = wrapAngle(this.angle + this.rollIn * turn * dt);
    // Rotate: the nose comes up only once there's enough speed.
    const canRotate = this.speed >= s.vStall * 0.92;
    const want = canRotate && this.pitchIn > 0 ? s.rotate * this.pitchIn : 0;
    this.pitch = approach(this.pitch, want, s.pitchRate * 0.5 * dt);
    if (canRotate && this.pitch > 0.06 && this.liftRatio >= 0.95) {
      this.onGround = false;
      this.y = ground + CONFIG.groundClear + 0.2;
      this.vy = this.speed * Math.sin(this.pitch);
      this.lastEvent = 'takeoff';
    }
  }

  #fly(dt, drag) {
    const s = this.spec, a = this.authority;
    if (this.pitchIn) this.pitch = clamp(this.pitch + this.pitchIn * s.pitchRate * a * dt, -s.maxPitch, s.maxPitch);
    else this.pitch = approach(this.pitch, 0, (s.pitchTrim ?? 0) * dt); // stick released: the nose drifts back to level
    if (this.rollIn) this.roll = clamp(this.roll + this.rollIn * s.rollRate * a * dt, -s.maxRoll, s.maxRoll);
    else this.roll = approach(this.roll, 0, CONFIG.levelRate * dt);
    // Bank to turn (and a little rudder from the stick for low-speed control).
    this.angle = wrapAngle(this.angle + (Math.sin(this.roll) * s.turnRate * a + this.rollIn * 0.12 * a) * dt);
    // Speed: thrust, drag, and gravity along the flight path.
    this.speed = clamp(this.speed + (this.throttle * s.thrust - drag - G * Math.sin(this.pitch)) * dt, 0, s.vMax);
    // Not enough lift (slow, or banked hard): sink; the nose drops in a stall.
    const lack = Math.max(0, 1 - this.liftRatio * Math.cos(this.roll));
    this.sink = approach(this.sink, lack * s.sinkMax, G * dt);
    this.stalled = this.speed < s.vStall * 0.85;
    // Ground effect: just above the runway a stall doesn't drop the nose, so a power-off flare settles gently.
    const nearGround = this.y - this.groundY < CONFIG.groundEffect;
    if (this.stalled && !nearGround) this.pitch = Math.max(-s.maxPitch, this.pitch - CONFIG.stallDrop * dt);
    this.vy = this.speed * Math.sin(this.pitch) - this.sink;
  }

  /** The ceiling and the edge of the map: the plane is nudged back, not stopped. */
  #limits(dt, world) {
    const s = this.spec, B = world.bounds, m = CONFIG.edgeMargin;
    if (this.y > s.ceiling) { this.y = s.ceiling; this.vy = Math.min(0, this.vy); this.pitch = Math.min(this.pitch, 0); }
    if (this.onGround || !B) return;
    const out = this.x < B.minX + m || this.x > B.maxX - m || this.z < B.minZ + m || this.z > B.maxZ - m;
    if (out) {
      const home = Math.atan2((B.minZ + B.maxZ) / 2 - this.z, (B.minX + B.maxX) / 2 - this.x);
      const d = wrapAngle(home - this.angle);
      this.angle = wrapAngle(this.angle + Math.sign(d) * Math.min(Math.abs(d), CONFIG.turnBack * dt));
      this.roll = approach(this.roll, Math.sign(d) * 0.5, dt);
    }
    this.x = clamp(this.x, B.minX + 2, B.maxX - 2); this.z = clamp(this.z, B.minZ + 2, B.maxZ - 2);
  }

  /** Ground, water and buildings. */
  #contacts(world, bus) {
    const s = this.spec;
    const ground = world.groundHeight(this.x, this.z);
    this.groundY = ground;
    // Buildings and other boxes taller than the plane's belly.
    const r = world.resolveCircle(this.x, this.z, s.width / 2, this.y + (this.onGround ? 0.6 : 0));
    if (r.hit && (r.x !== this.x || r.z !== this.z)) {
      const impact = this.speed;
      this.x = r.x; this.z = r.z;
      if (impact > 4) this.#crash(impact * CONFIG.damageBuildingMul, bus);
      this.speed *= this.onGround ? 0.3 : 0.2;
    }
    if (this.onGround) { this.y = ground; return; }
    if (this.y > ground + CONFIG.groundClear) return;
    // Touchdown.
    const wet = world.waterDepth(this.x, this.z) > 0.6;
    const gentle = this.vy > -s.landSink && Math.abs(this.roll) < 0.35 && this.pitch > -0.2;
    this.y = ground; this.onGround = true;
    if (wet) { this.#crash(s.crashDamage, bus); this.speed = 0; this.lastEvent = 'ditch'; }
    else if (!gentle) { this.#crash(s.crashDamage * clamp(-this.vy / s.landSink, 0.6, 3), bus); this.speed *= 0.4; }
    else this.lastEvent = 'landed';
    this.vy = 0; this.sink = 0; this.pitch = 0; this.roll = 0;
  }

  #crash(amount, bus) {
    const before = this.health;
    this.health = Math.max(0, this.health - amount);
    this.lastEvent = 'crash';
    bus?.emit('vehicle:crash', { body: this, impact: amount });
    if (before > 0 && this.health === 0) bus?.emit('vehicle:destroyed', { body: this });
  }

  /** Back to a parking spot, repaired. */
  reset(x, z, angle) {
    this.x = x; this.z = z; this.angle = angle; this.y = 0;
    this.speed = 0; this.throttle = 0; this.pitch = 0; this.roll = 0; this.vy = 0; this.sink = 0;
    this.health = this.spec.maxHealth; this.onGround = true;
  }
}
