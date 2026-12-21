// @ts-check
import { buildBoar, animateBoar } from '../render/models/creatureModels.js';
import { damp, lerpAngle } from '../core/math.js';
import { HE } from '../ui/strings.he.js';

/**
 * Haifa's wild boars: they wander the streets of the Carmel, charge anyone on foot who comes too close,
 * get knocked over by cars and weapons, and come back for more.
 */
const CONFIG = {
  wanderSpeed: 1.3, chargeSpeed: 8.5, fleeSpeed: 6, radius: 0.7,
  noticeDist: 11, giveUpDist: 26, hitDist: 1.3, hitDamage: 12, hitCooldown: 2.5,
  stunTime: 4, fleeTime: 5, leash: 70, activeDist: 220, toastEvery: 60,
};

export class Boars {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.toastCd = 0;
    this.list = (game.layout.boarSpawns ?? []).map((s) => {
      const rig = buildBoar();
      game.renderer.scene.add(rig.root);
      return { home: s, x: s.x, z: s.z, y: 0, angle: Math.random() * 6.28, mode: 'wander', t: 0, hitCd: 0, phase: 0, speed: 0, turnT: 0, rig };
    });
  }

  /** A weapon (or anything) hits boars within `r` of (x, z). Returns how many. */
  hitArea(x, z, r, { push = 0, scare = false } = {}) {
    let n = 0;
    for (const b of this.list) {
      const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz);
      if (!(d < r + CONFIG.radius)) continue;
      n++;
      if (scare && !push) { b.mode = 'flee'; b.t = CONFIG.fleeTime; continue; }
      b.mode = 'stun'; b.t = CONFIG.stunTime;
      if (push && d > 1e-3) { b.x += (dx / d) * push; b.z += (dz / d) * push; }
    }
    return n;
  }

  /** @param {number} dt */
  update(dt) {
    const g = this.game, p = g.crew.active, v = p.vehicle, pb = v ? v.body : p.body;
    this.toastCd -= dt;
    for (const b of this.list) {
      const near = Math.hypot(pb.x - b.x, pb.z - b.z);
      b.rig.root.visible = near < CONFIG.activeDist;
      if (!b.rig.root.visible) continue;
      b.t -= dt; b.hitCd -= dt;
      let want = 0, dir = b.angle;
      if (b.mode === 'stun') { if (b.t <= 0) { b.mode = 'flee'; b.t = CONFIG.fleeTime; } }
      else if (b.mode === 'flee') { want = CONFIG.fleeSpeed; dir = Math.atan2(b.z - pb.z, b.x - pb.x); if (b.t <= 0) b.mode = 'wander'; }
      else if (b.mode === 'charge') {
        want = CONFIG.chargeSpeed; dir = Math.atan2(pb.z - b.z, pb.x - b.x);
        if (v || p.down || near > CONFIG.giveUpDist) b.mode = 'wander';
        else if (near < CONFIG.hitDist && b.hitCd <= 0) {
          b.hitCd = CONFIG.hitCooldown;
          p.damage(CONFIG.hitDamage, g.bus);
          p.body.vy = 4; p.body.grounded = false;
          g.bus.emit('boar:hit', { x: b.x, z: b.z });
          g.hud.toast(HE.toasts2.boarHit, 2500);
          b.mode = 'flee'; b.t = 2;
        }
      } else {
        want = CONFIG.wanderSpeed;
        b.turnT -= dt;
        const hd = Math.hypot(b.home.x - b.x, b.home.z - b.z);
        if (hd > CONFIG.leash) dir = Math.atan2(b.home.z - b.z, b.home.x - b.x);
        else if (b.turnT <= 0) { b.turnT = 2 + Math.random() * 4; b.angle += (Math.random() - 0.5) * 2.5; dir = b.angle; }
        if (!v && !p.down && near < CONFIG.noticeDist) {
          b.mode = 'charge';
          if (this.toastCd <= 0) { this.toastCd = CONFIG.toastEvery; g.hud.toast(HE.toasts2.boarCharge, 3000); }
          g.bus.emit('boar:charge', { x: b.x, z: b.z });
        }
      }
      // Cars knock boars over.
      if (v && near < 2.2 && Math.abs(v.body.forwardSpeed) > 5 && b.mode !== 'stun') {
        b.mode = 'stun'; b.t = CONFIG.stunTime;
        v.body.health = Math.max(0, v.body.health - 4);
        g.bus.emit('boar:hit', { x: b.x, z: b.z, car: true });
      }
      b.angle = lerpAngle(b.angle, dir, damp(6, dt));
      b.speed += (want - b.speed) * damp(5, dt);
      const nx = b.x + Math.cos(b.angle) * b.speed * dt, nz = b.z + Math.sin(b.angle) * b.speed * dt;
      const r = g.colliders.resolveCircle(nx, nz, CONFIG.radius, b.y);
      if (Math.hypot(r.x - nx, r.z - nz) > 0.01 && b.mode === 'wander') b.turnT = 0;
      b.x = r.x; b.z = r.z;
      b.y = g.colliders.groundHeight(b.x, b.z);
      if (g.water.bodyAt(b.x, b.z)) { b.angle += Math.PI; b.x -= Math.cos(b.angle) * 0.5; } // boars don't swim
      b.phase += b.speed * dt * 4;
    }
  }

  /** Copy to the models (once per render). */
  sync() {
    for (const b of this.list) {
      if (!b.rig.root.visible) continue;
      b.rig.root.position.set(b.x, b.y, b.z);
      b.rig.root.rotation.y = -b.angle;
      animateBoar(b.rig, b.phase, Math.min(1, b.speed / 6), b.mode === 'stun');
    }
  }
}
