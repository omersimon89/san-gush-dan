// @ts-check
import { Projectile } from '../physics/Projectile.js';
import { buildChair } from '../render/models/itemModels.js';
import { materials } from '../render/materials.js';

/**
 * Thrown plastic chairs: spawning, flight, and hits on drones, the guard, vehicles and (oops) friends.
 * Emits 'combat:hit' { by, target: 'drone'|'guard'|'vehicle'|'player' }.
 */
const CONFIG = { speed: 17, lift: 4.5, max: 40, guardStun: 6, vehicleDamage: 8, friendDamage: 12 };

export class Combat {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    /** @type {{p: Projectile, mesh: import('three').Group, rx:number, ry:number, rz:number}[]} */
    this.chairs = [];
  }

  /** @param {import('../entities/Player.js').Player} player @param {number} yaw */
  throwChair(player, yaw) {
    const b = player.body, dx = Math.cos(yaw), dz = Math.sin(yaw);
    this.game.bus.emit('combat:throw', { x: b.x, z: b.z });
    const p = new Projectile(b.x + dx * 0.6, b.y + 1.6, b.z + dz * 0.6, dx * CONFIG.speed + b.vx * 0.5, CONFIG.lift, dz * CONFIG.speed + b.vz * 0.5, player);
    const mesh = buildChair(materials());
    this.game.renderer.scene.add(mesh);
    this.chairs.push({ p, mesh, rx: (Math.random() - 0.5) * 14, ry: (Math.random() - 0.5) * 10, rz: -8 - Math.random() * 6 });
    b.angle = yaw;
    player.startThrow();
    if (this.chairs.length > CONFIG.max) {
      const i = this.chairs.findIndex((c) => c.p.resting);
      this.#remove(i >= 0 ? i : 0);
    }
  }

  /** @param {number} dt */
  update(dt) {
    const g = this.game;
    for (const c of this.chairs) {
      c.p.step(dt, g.colliders);
      if (c.p.dangerous) this.#hits(c.p);
    }
    for (let i = this.chairs.length - 1; i >= 0; i--) if (!this.chairs[i].p.alive) this.#remove(i);
  }

  /** @param {Projectile} p */
  #hits(p) {
    const g = this.game, bus = g.bus;
    const hit = (target, kind) => { p.hits.add(target); p.deflect(); bus.emit('combat:hit', { by: p.owner, target: kind, obj: target }); };
    for (const d of g.drones) {
      if (d.alive && !p.hits.has(d) && Math.hypot(d.x - p.x, d.y - p.y, d.z - p.z) < 1.4) { d.hit(); hit(d, 'drone'); return; }
    }
    const gu = g.guard;
    if (gu && !gu.stunned && !p.hits.has(gu) && Math.hypot(gu.x - p.x, gu.z - p.z) < 0.8 && p.y < gu.y + 2.1) {
      gu.stun(CONFIG.guardStun); hit(gu, 'guard'); return;
    }
    const cop = g.police.chairHit(p);
    if (cop && !p.hits.has(cop)) { cop.stun(); hit(cop, 'cop'); return; }
    if (g.pedestrians.chairHit(p)) { p.deflect(); bus.emit('combat:hit', { by: p.owner, target: 'ped' }); return; }
    for (const v of g.vehicles) {
      if (p.hits.has(v) || p.y > v.body.y + v.spec.height + 0.2) continue;
      if (v.body.circles().some((c) => Math.hypot(c.x - p.x, c.z - p.z) < c.r + 0.3)) {
        v.body.health = Math.max(0, v.body.health - CONFIG.vehicleDamage);
        v.body.vx += p.vx * 0.08; v.body.vz += p.vz * 0.08;
        hit(v, 'vehicle'); return;
      }
    }
    for (const pl of g.crew.players) {
      if ((pl === p.owner && p.age < 0.6) || pl.vehicle || pl.down || p.hits.has(pl)) continue;
      if (Math.hypot(pl.body.x - p.x, pl.body.z - p.z) < 0.55 && p.y > pl.body.y && p.y < pl.body.y + 1.9) {
        pl.damage(CONFIG.friendDamage, bus);
        hit(pl, 'player'); return;
      }
    }
  }

  /** @param {number} i */
  #remove(i) {
    const [c] = this.chairs.splice(i, 1);
    c.mesh.removeFromParent();
  }

  /** @param {number} dt */
  sync(dt) {
    for (const c of this.chairs) {
      const p = c.p;
      c.mesh.position.set(p.x, p.y - 0.3, p.z);
      if (!p.resting) {
        c.mesh.rotation.x += c.rx * dt; c.mesh.rotation.y += c.ry * dt; c.mesh.rotation.z += c.rz * dt;
      }
    }
  }
}
