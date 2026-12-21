// @ts-check
import { pushOutOfVehicle } from '../physics/VehicleBody.js';
import { HE, fill, pick } from '../ui/strings.he.js';
import { DRONES } from '../data/police.js';
import { MONEY } from '../data/economy.js';

/**
 * Street-level rules between entities: getting run over, drift rewards, drone tickets,
 * bribing the guard, and the tow truck.
 */
const CONFIG = {
  runOverSpeed: 5, runOverDamage: 1.6, runOverCooldown: 1.2,
  driftLateral: 4, driftSpeed: 8, driftMinTime: 0.5, driftPerSecond: 6,
  ticketFoot: 7, ticketVehicle: 4,
  bribeRange: 3.5, bribeTime: 15, bribeCost: { avi: 10, other: 20 },
  droneReward: 10,
};

export class Encounters {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.driftT = 0;
    this.lastTicket = -Infinity;
  }

  /** @param {import('../entities/Player.js').Player} p */
  bribeCost(p) { return p.id === 'avi' ? CONFIG.bribeCost.avi : CONFIG.bribeCost.other; }

  /** Can the active player bribe the guard right now? */
  canBribe() {
    const g = this.game, p = g.crew.active, gu = g.guard;
    return !p.vehicle && !p.down && gu.blocking && Math.hypot(gu.x - p.body.x, gu.z - p.body.z) < CONFIG.bribeRange;
  }

  bribe() {
    const g = this.game, cost = this.bribeCost(g.crew.active);
    if (!g.kombina.spend(cost)) { g.hud.toast(fill(HE.toasts.notEnoughKombina, { cost })); return; }
    g.guard.bribe(CONFIG.bribeTime);
    g.hud.toast(fill(HE.toasts.bribed, { n: cost }));
  }

  /** @param {number} dt */
  update(dt) {
    this.#runOver();
    this.#drift(dt);
  }

  /** Cars vs people on foot (all crew members, active or not). */
  #runOver() {
    const g = this.game;
    for (const v of g.vehicles) {
      const b = v.body, speed = Math.hypot(b.vx, b.vz);
      for (const p of g.crew.players) {
        if (p.vehicle || p.down) continue;
        if (speed > CONFIG.runOverSpeed && p.hitCooldown <= 0 && b.circles().some((c) => Math.hypot(c.x - p.body.x, c.z - p.body.z) < c.r + p.body.radius)) {
          p.hitCooldown = CONFIG.runOverCooldown;
          p.damage(speed * CONFIG.runOverDamage, g.bus);
          p.body.vx = b.vx * 0.6; p.body.vz = b.vz * 0.6; p.body.vy = 4; p.body.grounded = false;
          if (v.driver === g.crew.active) g.hud.toast(fill(HE.toasts.runOver, { name: HE.characters[p.id].short }));
        }
        if (pushOutOfVehicle(p.body, b)) {
          const r = g.colliders.resolveCircle(p.body.x, p.body.z, p.body.radius, p.body.y);
          p.body.x = r.x; p.body.z = r.z;
        }
      }
    }
  }

  /** Long sideways slides earn Kombina. @param {number} dt */
  #drift(dt) {
    const g = this.game, v = g.crew.active.vehicle;
    const b = v?.body;
    if (b && Math.abs(b.lateralSpeed) > CONFIG.driftLateral && Math.hypot(b.vx, b.vz) > CONFIG.driftSpeed) {
      this.driftT += dt;
      return;
    }
    if (this.driftT > CONFIG.driftMinTime) {
      const n = Math.round(this.driftT * CONFIG.driftPerSecond);
      g.kombina.earn(n, 'drift');
      g.hud.toast(fill(HE.toasts.drift, { n }), 1800);
    }
    this.driftT = 0;
  }

  /**
   * A drone zaps a fine at the active player. Tickets from all drones are spaced at least DRONES.ticketGap apart.
   * @param {number} [mul] police drones hit harder @returns {boolean} whether a ticket was written
   */
  ticket(mul = 1) {
    const g = this.game, p = g.crew.active;
    if (g.time - this.lastTicket < DRONES.ticketGap) return false;
    this.lastTicket = g.time;
    if (p.vehicle) {
      const b = p.vehicle.body;
      b.health = Math.max(0, b.health - CONFIG.ticketVehicle * mul);
    } else {
      p.damage(CONFIG.ticketFoot * mul, g.bus);
    }
    const n = Math.round(MONEY.droneTicket * mul);
    g.wallet.fine(n, 'ticket');
    g.hud.toast(fill(pick(HE.toasts.ticket), { n }), 2200);
    return true;
  }

  droneDown() {
    const g = this.game;
    g.kombina.earn(CONFIG.droneReward, 'drone');
    g.wallet.earn(MONEY.droneDown, 'drone');
    g.hud.toast(fill(HE.toasts.droneDown, { n: CONFIG.droneReward, m: MONEY.droneDown }));
  }

  /** R: the municipal tow truck returns the active player's vehicle (or the one they own). */
  tow() {
    const g = this.game, p = g.crew.active;
    if (p.vehicle?.cable) return; // no tow truck for a cable car cabin
    const v = p.vehicle ?? g.vehicles.find((x) => x.owner === p.id) ?? g.vehicles[0];
    if (!v) return;
    if (v.driver && v.driver !== p) return;
    v.respawn();
    if (p.vehicle === v) {
      p.body.x = v.body.x; p.body.z = v.body.z;
    }
    g.hud.toast(HE.toasts.towed, 3500);
  }
}
