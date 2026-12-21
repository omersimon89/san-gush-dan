// @ts-check
import { POLICE } from '../data/police.js';
import { UNLOCK_EFFECTS } from '../data/unlocks.js';
import { MONEY } from '../data/economy.js';
import { HE, fill, pick } from '../ui/strings.he.js';

/**
 * Close contact with the law: inspectors write tickets, officers grab you.
 * The bust meter fills while an officer has hold of you (on foot, or next to your stopped car);
 * when it's full you're busted: fined, released at your spawn, stars cleared.
 * Also: knocking an officer over with a car is a serious crime.
 */
export class Arrest {
  /** @param {any} game @param {any} police */
  constructor(game, police) {
    this.game = game;
    this.police = police;
    this.bust = 0;
    this.pressure = 0;
  }

  reset() { this.bust = 0; this.pressure = 0; }

  /**
   * An officer / inspector is within grabbing range.
   * @param {import('../entities/Officer.js').Officer} o @param {ReturnType<import('./Police.js').Police['target']>} t
   */
  contact(o, t) {
    const g = this.game;
    if (o.kind === 'inspector') {
      if (o.ticketCd > 0) return;
      o.ticketCd = POLICE.ticket.every;
      if (t.onFoot) t.player.damage(POLICE.ticket.damage, g.bus);
      g.wallet.fine(MONEY.policeTicket, 'ticket');
      g.hud.toast(fill(pick(HE.toasts.ticket), { n: MONEY.policeTicket }), 2000);
      return;
    }
    if (t.onFoot) this.pressure = Math.max(this.pressure, 1 / POLICE.bustTime);
    else if (Math.hypot(t.vx, t.vz) < POLICE.carBustSpeed) this.pressure = Math.max(this.pressure, 1 / POLICE.carBustTime);
  }

  /** A police vehicle has your stopped car boxed in. @param {ReturnType<import('./Police.js').Police['target']>} t */
  pin(t) {
    if (!t.onFoot && Math.hypot(t.vx, t.vz) < POLICE.carBustSpeed) this.pressure = Math.max(this.pressure, 1 / POLICE.carBustTime);
  }

  /** @param {number} dt @param {ReturnType<import('./Police.js').Police['target']>} t */
  update(dt, t) {
    this.#runOverOfficers();
    if (this.pressure > 0 && !t.player.down) this.bust += this.pressure * dt;
    else this.bust = Math.max(0, this.bust - dt * POLICE.bustRecover);
    this.pressure = 0;
    if (this.bust >= 1) this.#busted(t.player);
  }

  /** Crew-driven vehicles knocking officers over. */
  #runOverOfficers() {
    const g = this.game;
    for (const o of this.police.officers) {
      if (o.out) continue;
      for (const v of g.vehicles) {
        const b = v.body, speed = Math.hypot(b.vx, b.vz);
        if (speed < 5 || !b.circles().some((c) => Math.hypot(c.x - o.x, c.z - o.z) < c.r + o.radius)) continue;
        o.knock(b.vx, b.vz);
        if (v.driver) g.wanted.crime('copHit', true);
        break;
      }
    }
  }

  /** @param {import('../entities/Player.js').Player} p */
  #busted(p) {
    const g = this.game;
    const mul = g.unlocks.has('lawyer') ? UNLOCK_EFFECTS.lawyerFineMul : 1;
    const fine = g.wallet.fine(Math.max(MONEY.bustMin, g.wallet.money * MONEY.bustShare) * mul, 'busted');
    if (p.vehicle) g.crew.getOff(p, true);
    p.body.place(p.spawn.x, p.spawn.z, p.spawn.angle);
    p.body.y = g.colliders.groundHeight(p.spawn.x, p.spawn.z);
    p.stealth = false;
    g.wanted.clear();
    this.police.clearAll();
    g.hud.banner(HE.hud.busted, fill(HE.hud.bustedSub, { n: fine }), POLICE.bustOverlay * 1000);
    g.bus.emit('busted', { player: p, fine });
  }
}
