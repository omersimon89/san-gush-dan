// @ts-check
import { HE, fill, pick } from '../../ui/strings.he.js';

/**
 * Avi: one phone call and the street behind him is "under renovation":
 * a barrier with cones appears across his path, blocking whoever follows. Costs Kombina.
 */
export const KOMBINA_CALL = { cost: 20, cooldown: 3, backFoot: 2.2, backVehicle: 5.2 };

export class KombinaCall {
  constructor() { this.cooldown = 0; this.cost = KOMBINA_CALL.cost; }

  /** @param {number} dt */
  update(dt) { this.cooldown = Math.max(0, this.cooldown - dt); }

  /** @param {import('./types.js').AbilityContext} ctx */
  trigger(ctx) {
    const C = KOMBINA_CALL;
    if (this.cooldown > 0) { ctx.toast(HE.toasts.notReady); return false; }
    if (!ctx.kombina.spend(this.cost)) { ctx.toast(fill(HE.toasts.notEnoughKombina, { cost: this.cost })); return false; }
    const p = ctx.player, src = p.vehicle ? p.vehicle.body : p.body;
    const back = p.vehicle ? C.backVehicle : C.backFoot;
    ctx.spawnRoadworks(src.x - Math.cos(src.angle) * back, src.z - Math.sin(src.angle) * back, src.angle);
    ctx.toast(pick(HE.toasts.kombinaCall));
    this.cooldown = C.cooldown;
    return true;
  }

  /** @param {import('./types.js').AbilityContext} ctx */
  status(ctx) {
    const C = KOMBINA_CALL;
    return {
      fill: this.cooldown > 0 ? 1 - this.cooldown / C.cooldown : Math.min(1, ctx.kombina.points / this.cost),
      ready: this.cooldown === 0 && ctx.kombina.points >= this.cost,
      active: false,
      extra: `-${this.cost}`,
    };
  }
}
