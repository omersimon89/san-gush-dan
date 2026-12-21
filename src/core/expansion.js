// @ts-check
import { Wallet } from '../systems/Wallet.js';
import { Planes } from '../systems/Planes.js';
import { Stores } from '../systems/Stores.js';
import { Jobs } from '../systems/Jobs.js';
import { Safehouses } from '../systems/Safehouses.js';
import { Airside } from '../systems/Airside.js';
import { CensoredZone } from '../systems/CensoredZone.js';
import { Highway } from '../systems/Highway.js';
import { CableCar } from '../systems/CableCar.js';

/**
 * The money economy and everything built on it (stores, jobs, safehouses) plus the flyable planes.
 * Game creates this once (before Save loads) and calls update / sync / interact / prompt; each system stays
 * in its own module. Systems that save register in `game.saveables` (Save.js stores them under `extra`).
 */
export class Expansion {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    game.wallet = new Wallet(game.bus);
    game.planes = new Planes(game);
    game.stores = new Stores(game);
    game.jobs = new Jobs(game);
    game.safehouses = new Safehouses(game);
    game.airside = new Airside(game);
    game.censored = new CensoredZone(game);
    game.highway = new Highway(game);
    game.cableCar = new CableCar(game);
    game.saveables = { wallet: game.wallet, stores: game.stores, safehouses: game.safehouses };
  }

  /** F: planes and the cable car first (getting out mid-air must never fall through to "get off"), then a fuel pump (works from a stopped car), counters, boards, beds. */
  interact() {
    const g = this.game;
    return g.planes.interact() || g.cableCar.interact() || g.highway.tryUse() || (!g.crew.active.vehicle && (g.safehouses.tryUse() || g.stores.tryUse() || g.jobs.tryUse()));
  }

  /** HUD prompt from the new systems ('' when none). */
  prompt() {
    const g = this.game;
    return g.planes.prompt() || g.cableCar.prompt() || g.highway.prompt() || g.safehouses.prompt() || g.stores.prompt() || g.jobs.prompt();
  }

  /** @param {number} dt @param {boolean} control */
  update(dt, control) {
    const g = this.game;
    g.planes.update(dt, control);
    g.stores.update(dt);
    g.jobs.update(dt);
    g.safehouses.update(dt);
    g.airside.update(dt);
    g.censored.update(dt);
    g.highway.update(dt);
    g.cableCar.update(dt);
  }

  /** @param {number} dt @param {number} t */
  sync(dt, t) {
    const g = this.game;
    g.planes.sync(dt, t);
    g.jobs.sync(dt);
    g.stores.sync(dt);
    g.censored.sync(dt);
    g.highway.sync(dt);
    g.cableCar.sync(dt, t);
  }
}
