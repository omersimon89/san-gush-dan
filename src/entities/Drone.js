// @ts-check
import * as THREE from 'three';
import { buildDrone } from '../render/models/creatureModels.js';
import { SpeechBubble } from '../render/SpeechBubble.js';
import { clamp, damp, lerp } from '../core/math.js';
import { HE } from '../ui/strings.he.js';
import { DRONES } from '../data/police.js';

/**
 * Municipal inspector drone. Patrols; when it spots you it follows you, says a warning, and only then zaps
 * fines, on a cooldown. After a couple of tickets it gets bored and goes back to its route for a while.
 * Ignores couriers (Courier Stealth). One white plastic chair brings it down; it respawns later.
 */
const CONFIG = { ...DRONES.municipal, hover: 5.5, back: 5, wreckTime: 6, respawn: 40 };

/** @typedef {{kind:'circle', cx:number, cz:number, r:number, alt:number} | {kind:'line', x1:number, z1:number, x2:number, z2:number, alt:number}} Patrol */

/** Police drones (★4+): see further, never give up, zap more often. */
const POLICE_DRONE = DRONES.police;

export class Drone {
  /**
   * @param {Patrol} patrol @param {THREE.Object3D} scene @param {import('../physics/Colliders.js').Colliders} colliders
   * @param {{police?: boolean}} [opts]
   */
  constructor(patrol, scene, colliders, opts = {}) {
    this.police = !!opts.police;
    this.cfg = this.police ? { ...CONFIG, ...POLICE_DRONE } : CONFIG;
    this.patrol = patrol;
    this.colliders = colliders;
    this.rig = buildDrone();
    scene.add(this.rig.root);
    this.bubble = new SpeechBubble(scene, 1.6);
    this.t = Math.random() * 20;
    const p = this.#patrolPoint();
    this.x = p.x; this.y = p.y; this.z = p.z;
    this.vx = 0; this.vy = 0; this.vz = 0;
    /** @type {'patrol'|'chase'|'falling'|'wreck'|'dead'} */
    this.state = 'patrol';
    this.fireCd = 2; this.timer = 0; this.spinRate = 0; this.rotor = 0; this.time = 0;
    /** Tickets written in this chase; bored = seconds left ignoring you. */
    this.tickets = 0; this.boredT = 0;
    this.beamT = 0;
    this.beamTarget = new THREE.Vector3();
    const beamGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.beam = new THREE.Line(beamGeo, new THREE.LineBasicMaterial({ color: '#ff3355' }));
    this.beam.visible = false;
    scene.add(this.beam);
  }

  get alive() { return this.state === 'patrol' || this.state === 'chase'; }

  #patrolPoint() {
    const p = this.patrol;
    if (p.kind === 'circle') return { x: p.cx + Math.cos(this.t * 0.25) * p.r, y: p.alt, z: p.cz + Math.sin(this.t * 0.25) * p.r };
    const u = (Math.sin(this.t * 0.1) + 1) / 2;
    return { x: lerp(p.x1, p.x2, u), y: p.alt, z: lerp(p.z1, p.z2, u) };
  }

  /** Fly toward a point at a capped speed. */
  #flyTo(gx, gy, gz, speed, dt) {
    const dx = gx - this.x, dy = gy - this.y, dz = gz - this.z, d = Math.hypot(dx, dy, dz);
    const s = Math.min(speed, d * 2);
    const k = damp(4, dt);
    this.vx = lerp(this.vx, d > 1e-3 ? (dx / d) * s : 0, k);
    this.vy = lerp(this.vy, d > 1e-3 ? (dy / d) * s : 0, k);
    this.vz = lerp(this.vz, d > 1e-3 ? (dz / d) * s : 0, k);
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
  }

  /**
   * @param {number} dt
   * @param {{x:number, y:number, z:number, stealth:boolean} | null} target
   * @param {(drone: Drone) => boolean | void} onTicket returns false when no ticket was written
   */
  update(dt, target, onTicket) {
    this.time += dt;
    this.beamT -= dt;
    this.boredT -= dt;
    const d2 = target ? Math.hypot(target.x - this.x, target.z - this.z) : Infinity;
    switch (this.state) {
      case 'patrol': {
        this.t += dt;
        const p = this.#patrolPoint();
        this.#flyTo(p.x, p.y, p.z, this.cfg.patrolSpeed, dt);
        if (target && !target.stealth && d2 < this.cfg.spot && this.boredT <= 0) {
          // Spotted: a warning first, the fine only if you're still around when it runs out.
          this.state = 'chase';
          this.fireCd = this.cfg.warnTime;
          this.tickets = 0;
          this.bubble.say(HE.speech.droneWarn, this.cfg.warnTime * 0.8);
        }
        break;
      }
      case 'chase': {
        if (!target || target.stealth || d2 > this.cfg.lose) { this.state = 'patrol'; break; }
        const nx = (target.x - this.x) / (d2 || 1), nz = (target.z - this.z) / (d2 || 1);
        this.#flyTo(target.x - nx * this.cfg.back, target.y + this.cfg.hover, target.z - nz * this.cfg.back, this.cfg.chaseSpeed, dt);
        this.fireCd -= dt;
        if (this.fireCd <= 0 && Math.hypot(d2, target.y - this.y) < this.cfg.fireRange) {
          this.fireCd = this.cfg.fireEvery;
          // onTicket returns false when a ticket was written a moment ago (by any drone): no beam, no fine.
          if (onTicket(this) === false) break;
          this.beamT = 0.25;
          this.beamTarget.set(target.x, target.y + 1, target.z);
          this.bubble.say(HE.speech.ticket, 1.2);
          if (++this.tickets >= this.cfg.maxTickets) { this.state = 'patrol'; this.boredT = this.cfg.bored ?? 0; }
        }
        break;
      }
      case 'falling': {
        this.vy -= 20 * dt;
        this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
        const g = this.colliders.groundHeight(this.x, this.z) + 0.15;
        if (this.y <= g) { this.y = g; this.state = 'wreck'; this.timer = this.cfg.wreckTime; this.spinRate = 0; }
        break;
      }
      case 'wreck':
        this.timer -= dt;
        if (this.timer <= 0) { this.state = 'dead'; this.timer = this.cfg.respawn; }
        break;
      case 'dead':
        this.timer -= dt;
        if (this.timer <= 0) {
          const p = this.#patrolPoint();
          this.x = p.x; this.y = p.y + 25; this.z = p.z;
          this.vx = this.vy = this.vz = 0;
          this.state = 'patrol';
        }
        break;
    }
  }

  dispose() {
    this.rig.root.removeFromParent();
    this.bubble.sprite.removeFromParent();
    this.beam.removeFromParent();
  }

  /** A chair hit it. */
  hit() {
    if (!this.alive) return;
    this.state = 'falling';
    this.vy = 2;
    this.vx *= 0.3; this.vz *= 0.3;
    this.spinRate = 9;
  }

  /** @param {number} dt */
  sync(dt) {
    const root = this.rig.root;
    root.visible = this.state !== 'dead';
    root.position.set(this.x, this.y, this.z);
    if (this.state === 'falling') { root.rotation.y += this.spinRate * dt; root.rotation.x += dt * 2; }
    else if (this.state === 'wreck') { root.rotation.x = 0.5; }
    else {
      root.rotation.set(clamp(this.vz * 0.04, -0.3, 0.3), root.rotation.y + dt * 0.3, clamp(-this.vx * 0.04, -0.3, 0.3));
    }
    const spinning = this.alive || this.state === 'falling';
    if (spinning) this.rotor += dt * 40;
    for (const r of this.rig.rotors) r.rotation.y = this.rotor;
    const blink = this.alive && Math.floor(this.time * 4) % 2 === 0;
    this.rig.red.emissiveIntensity = blink ? 1.5 : 0.1;
    this.rig.blue.emissiveIntensity = this.alive && !blink ? 1.5 : 0.1;
    this.beam.visible = this.beamT > 0 && this.alive;
    if (this.beam.visible) {
      const pos = /** @type {THREE.BufferAttribute} */ (this.beam.geometry.attributes.position);
      pos.setXYZ(0, this.x, this.y - 0.2, this.z);
      pos.setXYZ(1, this.beamTarget.x, this.beamTarget.y, this.beamTarget.z);
      pos.needsUpdate = true;
      this.beam.geometry.computeBoundingSphere();
    }
    this.bubble.update(dt, this.x, this.y + 0.3, this.z);
  }
}
