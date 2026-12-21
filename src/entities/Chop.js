// @ts-check
import * as THREE from 'three';
import { buildDog, animateDog } from '../render/models/creatureModels.js';
import { SpeechBubble } from '../render/SpeechBubble.js';
import { damp, lerpAngle } from '../core/math.js';
import { HE } from '../ui/strings.he.js';

/**
 * Chop, Daniel's tiny furious pinscher. Trots at his heel, rides in the e-bike basket,
 * and barks at trouble (guards, inspector drones) before you see it.
 */
const CONFIG = { maxSpeed: 9.5, follow: 1.0, side: 0.6, teleport: 22, barkRange: 15, barkCooldown: 4, radius: 0.2 };

export class Chop {
  /** @param {import('./Player.js').Player} owner @param {THREE.Object3D} scene */
  constructor(owner, scene) {
    this.owner = owner;
    this.rig = buildDog();
    scene.add(this.rig.root);
    this.bubble = new SpeechBubble(scene, 1.3);
    this.x = owner.body.x - 1; this.z = owner.body.z; this.y = owner.body.y;
    this.angle = owner.body.angle; this.speed = 0; this.phase = 0;
    this.barkCd = 2;
    this.inBasket = false;
    this._v = new THREE.Vector3();
  }

  /**
   * @param {number} dt @param {import('../physics/Colliders.js').Colliders} colliders
   * @param {{x:number, z:number}[]} threats @param {boolean} ownerActive @param {import('../core/EventBus.js').EventBus} bus
   */
  update(dt, colliders, threats, ownerActive, bus) {
    this.barkCd -= dt;
    const o = this.owner, ob = o.body;
    this.inBasket = !!(o.vehicle && o.vehicle.view?.basket); // planes and cable-car cabins have no basket (or view)
    const hidden = (o.vehicle && !this.inBasket) || o.down;
    this.rig.root.visible = !hidden;
    if (this.inBasket || hidden) { this.x = ob.x; this.z = ob.z; this.speed = 0; }
    else {
      const fx = Math.cos(ob.angle), fz = Math.sin(ob.angle);
      const tx = ob.x - fx * CONFIG.follow + fz * CONFIG.side, tz = ob.z - fz * CONFIG.follow - fx * CONFIG.side;
      const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
      if (d > CONFIG.teleport) { this.x = tx; this.z = tz; }
      const want = d > 0.35 ? Math.min(CONFIG.maxSpeed, d * 3.5) : 0;
      this.speed += (want - this.speed) * damp(10, dt);
      if (d > 0.01 && this.speed > 0.1) {
        this.x += (dx / d) * this.speed * dt;
        this.z += (dz / d) * this.speed * dt;
        this.angle = lerpAngle(this.angle, Math.atan2(dz, dx), damp(12, dt));
      } else {
        this.angle = lerpAngle(this.angle, ob.angle, damp(4, dt));
      }
      const r = colliders.resolveCircle(this.x, this.z, CONFIG.radius, this.y);
      this.x = r.x; this.z = r.z;
      this.y = colliders.groundHeight(this.x, this.z);
    }
    if (!hidden && this.barkCd <= 0 && threats.some((t) => Math.hypot(t.x - this.x, t.z - this.z) < CONFIG.barkRange)) {
      this.bubble.say(HE.speech.bark, 1.3);
      this.barkCd = CONFIG.barkCooldown;
      if (ownerActive) bus.emit('chop:bark');
    }
  }

  /** @param {number} dt */
  sync(dt) {
    const root = this.rig.root;
    if (this.inBasket && this.owner.vehicle) {
      const v = this.owner.vehicle;
      v.view.basket.getWorldPosition(this._v);
      root.position.copy(this._v);
      root.rotation.set(v.roll, -v.body.angle, 0, 'YXZ');
      animateDog(this.rig, this.phase += dt * 3, 0, true);
    } else {
      root.position.set(this.x, this.y, this.z);
      root.rotation.set(0, -this.angle, 0, 'YXZ');
      this.phase += this.speed * dt * 4;
      animateDog(this.rig, this.phase, Math.min(1, this.speed / 4), this.speed < 0.2);
    }
    this.bubble.update(dt, root.position.x, root.position.y + 0.5, root.position.z);
  }
}
