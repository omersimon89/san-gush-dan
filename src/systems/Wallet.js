// @ts-check
import { MONEY } from '../data/economy.js';

/**
 * The crew's shekels (₪), shared by all three. Kombina is street cred (abilities, bribes, the K shop);
 * money is cash: pickups, jobs, mission pay and the King's blessing come in; fines, shops and the garage go out.
 * Pure logic. Emits 'money:change' {n, reason, balance} (n < 0 when money left).
 */
export class Wallet {
  /** @param {import('../core/EventBus.js').EventBus} [bus] */
  constructor(bus, start = MONEY.start) {
    this.bus = bus;
    this.money = start;
    this.lifetime = 0;
  }

  /** @param {number} n @param {string} [reason] */
  earn(n, reason = '') {
    n = Math.round(n);
    if (!(n > 0)) return;
    this.money = Math.min(MONEY.max, this.money + n);
    this.lifetime += n;
    this.bus?.emit('money:change', { n, reason, balance: this.money });
  }

  /** Pay for something. @param {number} n @returns {boolean} false (and nothing paid) when short */
  spend(n, reason = '') {
    n = Math.round(n);
    if (n < 0 || this.money < n) return false;
    this.money -= n;
    this.bus?.emit('money:change', { n: -n, reason, balance: this.money });
    return true;
  }

  /** A fine takes what it can: you can't go below zero. @returns {number} what was taken */
  fine(n, reason = 'fine') {
    const taken = Math.min(this.money, Math.max(0, Math.round(n)));
    if (taken > 0) {
      this.money -= taken;
      this.bus?.emit('money:change', { n: -taken, reason, balance: this.money });
    }
    return taken;
  }

  toJSON() { return { money: this.money, lifetime: this.lifetime }; }

  /** @param {{money?:number, lifetime?:number}|undefined} d */
  load(d) {
    if (!d) return;
    this.money = Math.max(0, Math.min(MONEY.max, Math.round(d.money ?? this.money)));
    this.lifetime = Math.max(0, d.lifetime ?? 0);
  }
}
