// @ts-check
import { HE } from '../ui/strings.he.js';

/**
 * Ben Gurion's restricted aircraft zone (layout.airport.airside: runway + apron). Walking or driving in = five stars
 * at once, a siren toast and 'airside:breach' on the bus. It fires on entering, not every frame; staying inside
 * re-raises the stars after a cooldown if they've dropped. Someone already flying a plane is a pilot, not a trespasser.
 * Also: toasts when you enter an army base or the Hermon's sled run (once per visit).
 */
export const AIRSIDE = { stars: 5, cooldown: 20 };

export class Airside {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.inside = false;
    this.cd = 0;
    /** @type {string|null} */ this.zone = null;
  }

  /** Where the active crew member is, and whether they're flying. */
  #where() {
    const p = this.game.crew.active, v = p.vehicle;
    const b = v ? v.body : p.body;
    return { x: b.x, z: b.z, flying: !!v?.plane };
  }

  /** @param {number} dt */
  update(dt) {
    const g = this.game, A = g.layout.airport?.airside;
    this.cd = Math.max(0, this.cd - dt);
    if (g.interiors?.inside) { this.inside = false; return; }
    const w = this.#where();
    if (A) {
      const inside = !w.flying && w.x >= A.minX && w.x <= A.maxX && w.z >= A.minZ && w.z <= A.maxZ;
      const entered = inside && !this.inside;
      if (inside && g.wanted.stars < AIRSIDE.stars && (entered || this.cd <= 0)) this.#breach();
      this.inside = inside;
    }
    this.#zoneToasts(w.x, w.z);
  }

  /** Five stars now; the toast and the bus event at most once per cooldown. */
  #breach() {
    const g = this.game;
    g.wanted.raiseTo(AIRSIDE.stars, true);
    if (this.cd > 0) return;
    g.hud.toast(HE.toasts2.airside, 5000);
    g.bus.emit('airside:breach', {});
    this.cd = AIRSIDE.cooldown;
  }

  /** One toast per visit for the bases and the sled run (Petah Tikva has its own: CensoredZone.js). */
  #zoneToasts(x, z) {
    const L = this.game.layout;
    const zones = [
      ...(L.bases ?? []).map((b) => ({ key: 'base', r: b.rect })),
      ...L.areas.filter((a) => a.key === 'sledRun').map((a) => ({ key: 'sled', r: a })),
    ].filter(Boolean);
    const now = zones.find((q) => x >= q.r.minX && x <= q.r.maxX && z >= q.r.minZ && z <= q.r.maxZ);
    const key = now ? now.key + now.r.minX : null;
    if (key && key !== this.zone) this.game.hud.toast(HE.toasts2[{ base: 'baseEnter', sled: 'sledRun' }[now.key]], 4500);
    this.zone = key;
  }
}
