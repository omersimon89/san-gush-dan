// @ts-check
import { HE } from '../../ui/strings.he.js';

/**
 * Daniel: with the blue delivery bag on, guards and inspector drones simply don't see him.
 * Riding the e-bike is fine (that's what couriers do); sprinting or jumping on foot blows the cover.
 */
export const STEALTH = { duration: 15, cooldown: 8, breakSpeed: 5 };

export class CourierStealth {
  constructor() {
    this.active = false;
    this.remaining = 0;
    this.cooldown = 0;
  }

  /** @param {number} dt @param {import('./types.js').AbilityContext} ctx */
  update(dt, ctx) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const p = ctx.player;
    if (this.active) {
      this.remaining -= dt;
      const onFoot = !p.vehicle;
      if (onFoot && ((ctx.sprinting && p.body.speed > STEALTH.breakSpeed) || !p.body.grounded)) this.#end(ctx, true);
      else if (this.remaining <= 0) this.#end(ctx, false);
    }
    p.stealth = this.active;
  }

  /** @param {import('./types.js').AbilityContext} ctx */
  trigger(ctx) {
    if (this.active) { this.#end(ctx, false); return true; }
    if (this.cooldown > 0) { ctx.toast(HE.toasts.notReady); return false; }
    this.active = true;
    this.remaining = STEALTH.duration;
    ctx.player.stealth = true;
    ctx.toast(HE.toasts.stealthOn);
    return true;
  }

  /** @param {import('./types.js').AbilityContext} ctx @param {boolean} broken */
  #end(ctx, broken) {
    this.active = false;
    this.cooldown = STEALTH.cooldown;
    ctx.player.stealth = false;
    ctx.toast(broken ? HE.toasts.stealthBroken : HE.toasts.stealthOff);
  }

  status() {
    return {
      fill: this.active ? this.remaining / STEALTH.duration : 1 - this.cooldown / STEALTH.cooldown,
      ready: !this.active && this.cooldown === 0,
      active: this.active,
      extra: this.active ? `${Math.ceil(this.remaining)}s` : '',
    };
  }
}
