// @ts-check
import { buildPickup } from '../render/models/itemModels.js';
import { materials } from '../render/materials.js';
import { PICKUP_TYPES } from '../data/spots.js';
import { MONEY } from '../data/economy.js';
import { HE, fill } from '../ui/strings.he.js';

/**
 * Falafel (health), white plastic chairs (Hezi's ammo, crew stash) and cash envelopes (Kombina).
 * Grab them on foot or by driving through. They come back after a while.
 */
export class Pickups {
  /** @param {any} game @param {{type:'falafel'|'chair'|'cash', x:number, z:number}[]} spots */
  constructor(game, spots) {
    this.game = game;
    this.time = 0;
    this.fullCd = 0;
    const M = materials();
    this.items = spots.map((s, i) => {
      const view = buildPickup(s.type, M);
      view.root.position.set(s.x, game.colliders.groundHeight(s.x, s.z), s.z);
      game.renderer.scene.add(view.root);
      return { ...s, cfg: PICKUP_TYPES[s.type], view, active: true, respawnT: 0, phase: i * 1.7 };
    });
  }

  /** @param {number} dt */
  update(dt) {
    this.fullCd -= dt;
    const g = this.game, p = g.crew.active;
    if (p.down) return;
    const src = p.vehicle ? p.vehicle.body : p.body;
    for (const it of this.items) {
      if (!it.active) {
        if ((it.respawnT -= dt) <= 0) { it.active = true; it.view.root.visible = true; }
        continue;
      }
      const reach = p.vehicle ? Math.max(it.cfg.radius, p.vehicle.spec.width / 2 + 0.9) : it.cfg.radius;
      if (Math.hypot(src.x - it.x, src.z - it.z) > reach) continue;
      if (!this.#apply(it, p)) continue;
      it.active = false;
      it.respawnT = it.cfg.respawn;
      it.view.root.visible = false;
      g.bus.emit('pickup', { type: it.type, player: p });
    }
  }

  /** @returns {boolean} consumed */
  #apply(it, p) {
    const g = this.game, n = it.cfg.amount;
    if (it.type === 'falafel') {
      if (p.health >= p.character.maxHealth) {
        if (this.fullCd <= 0) { g.hud.toast(HE.toasts.healthFull); this.fullCd = 6; }
        return false;
      }
      p.health = Math.min(p.character.maxHealth, p.health + n);
      g.hud.toast(fill(HE.toasts.falafel, { n }));
    } else if (it.type === 'chair') {
      // The white chair is the weapons icon: chairs for the stash, and ammo for every gun you could carry.
      const ammo = g.weapons?.restock() ?? [];
      if (g.crew.chairs >= g.crew.maxChairs && !ammo.length) return false;
      g.crew.chairs = Math.min(g.crew.maxChairs, g.crew.chairs + n);
      if (!ammo.length) g.hud.toast(fill(HE.toasts.chairs, { n }));
    } else {
      g.kombina.earn(n, 'cash');
      g.wallet.earn(MONEY.cashPickup, 'cash');
      g.hud.toast(fill(HE.toasts.cash, { n, m: MONEY.cashPickup }));
    }
    return true;
  }

  /** @param {number} dt */
  sync(dt) {
    this.time += dt;
    for (const it of this.items) {
      if (!it.active) continue;
      it.view.icon.rotation.y = this.time * 1.8 + it.phase;
      it.view.icon.position.y = 0.9 + Math.sin(this.time * 2.2 + it.phase) * 0.12;
      /** @type {any} */ (it.view.ring.material).opacity = 0.45 + Math.sin(this.time * 3 + it.phase) * 0.25;
    }
  }
}
