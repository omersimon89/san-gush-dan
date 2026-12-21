// @ts-check
import { HE } from '../../ui/strings.he.js';

/**
 * Hezi: throws white plastic chairs (ammo from chair pickups). Chair hits and getting hurt fill his Rage;
 * at 100% he enters Flight Mode: free chairs in volleys of three and faster legs, until it drains.
 */
export const RAGE = { throwCooldown: 0.45, rageCooldown: 0.2, duration: 8, perHit: 20, perDamage: 1.5, volley: 3, spread: 0.14, speedMul: 1.3 };

export class FlightRage {
  constructor() {
    this.cooldown = 0;
    this.rageActive = false;
    this.rageTime = 0;
  }

  /** @param {number} dt @param {import('./types.js').AbilityContext} ctx */
  update(dt, ctx) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const p = ctx.player;
    if (this.rageActive) {
      this.rageTime -= dt;
      p.rage = (100 * Math.max(0, this.rageTime)) / RAGE.duration;
      if (this.rageTime <= 0) {
        this.rageActive = false;
        p.rage = 0;
        p.speedMul = 1;
        ctx.toast(HE.toasts.rageOff);
      }
    } else if (p.rage >= 100) {
      this.rageActive = true;
      this.rageTime = RAGE.duration;
      p.speedMul = RAGE.speedMul;
      ctx.toast(HE.toasts.rageOn, 3500);
    }
  }

  /** @param {import('./types.js').AbilityContext} ctx */
  trigger(ctx) {
    const p = ctx.player;
    if (p.vehicle) { ctx.toast(HE.toasts.noThrowInCar); return false; }
    if (this.cooldown > 0) return false;
    if (!this.rageActive && ctx.crew.chairs <= 0) { ctx.toast(HE.toasts.noChairs); return false; }
    if (this.rageActive) {
      const half = (RAGE.volley - 1) / 2;
      for (let k = 0; k < RAGE.volley; k++) ctx.throwChair(p, ctx.aimYaw + (k - half) * RAGE.spread);
      this.cooldown = RAGE.rageCooldown;
    } else {
      ctx.crew.chairs--;
      ctx.throwChair(p, ctx.aimYaw);
      this.cooldown = RAGE.throwCooldown;
    }
    return true;
  }

  /** Add rage (ignored while already raging). @param {{rage:number}} p @param {number} n */
  addRage(p, n) {
    if (!this.rageActive) p.rage = Math.min(100, p.rage + n);
  }

  /** @param {import('./types.js').AbilityContext} ctx */
  status(ctx) {
    return {
      fill: ctx.player.rage / 100,
      ready: this.rageActive || ctx.crew.chairs > 0,
      active: this.rageActive,
      extra: `🪑 ×${ctx.crew.chairs}`,
    };
  }
}
