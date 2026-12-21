// @ts-check
import { HAZARDS } from '../data/events.js';
import { WATER } from '../physics/Water.js';
import { HE } from '../ui/strings.he.js';

/**
 * Map hazards and hideouts: Dead Sea sinkholes swallow whoever drives into them, the Bursa crater hides you
 * from the police, and the Dead Sea makes you float (whether you like it or not). Route 90's sinkholes open
 * right in front of you; ice, mud and the Taba border get a word in too.
 */
export class Hazards {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.sinkholes = game.layout.sinkholes;
    this.hideouts = game.layout.hideouts;
    this.toastCd = { crater: 0, deadSea: 0, ice: 0, mud: 0, taba: 0 };
    /** Route 90 sinkholes: hidden until you come close. */
    this.sudden = (game.layout.suddenSinkholes ?? []).map((s) => ({ ...s, open: false }));
  }

  /** Is the target hiding in a hideout (the crater floor)? Returns a heat-decay multiplier, or 0. */
  hiding(t) {
    for (const h of this.hideouts) {
      if (t.y < h.belowY && t.x > h.minX && t.x < h.maxX && t.z > h.minZ && t.z < h.maxZ) return HAZARDS.crater.hideDecay;
    }
    return 0;
  }

  /** @param {number} dt */
  update(dt) {
    const g = this.game, p = g.crew.active;
    for (const k of Object.keys(this.toastCd)) this.toastCd[k] -= dt;
    if (p.down) return;
    const v = p.vehicle, b = v ? v.body : p.body;
    this.#sudden(b);
    this.#sinkholes(p, v, b);
    this.#surfaces(p, v, b);
    if (this.hiding(b) && this.toastCd.crater <= 0) { this.toastCd.crater = HAZARDS.toastCooldown; g.hud.toast(HE.hazards.crater, 4000); }
    const body = g.water.bodyAt(b.x, b.z);
    if (body?.salty && !v && p.body.waterDepth > WATER.swim && this.toastCd.deadSea <= 0) {
      this.toastCd.deadSea = HAZARDS.toastCooldown;
      g.hud.toast(HE.toasts2.floatBack, 4000);
    }
  }

  #sudden(b) {
    const g = this.game, S = HAZARDS.sudden;
    this.sudden.forEach((s, i) => {
      const d = Math.hypot(b.x - s.x, b.z - s.z);
      if (!s.open && d < S.openDist) {
        s.open = true;
        this.sinkholes.push(s);
        g.world.openSinkhole?.(i);
        g.hud.toast(HE.toasts2.suddenSinkhole, 3000);
        g.bus.emit('hazard:opened', { x: s.x, z: s.z });
      } else if (s.open && d > S.closeDist) {
        s.open = false;
        this.sinkholes.splice(this.sinkholes.indexOf(s), 1);
        g.world.closeSinkhole?.(i);
      }
    });
  }

  /** One-line warnings for ice, mud and the border; mud also slows you down. */
  #surfaces(p, v, b) {
    const g = this.game, surf = g.colliders.surfaceAt(b.x, b.z);
    const say = (k, text) => { if (this.toastCd[k] <= 0) { this.toastCd[k] = HAZARDS.toastCooldown; g.hud.toast(text, 3500); } };
    if (surf === 'ice' && v) say('ice', HE.toasts2.ice);
    if (surf === 'mud') { say('mud', HE.toasts2.mud); if (!v) p.body.slowT = HAZARDS.mudSlow; }
    const T = g.layout.taba;
    if (T && Math.abs(b.x - T.x) < 6 && b.z > T.gateZ[0] - 2 && b.z < T.gateZ[1] + 2) say('taba', HE.toasts2.taba);
  }

  #sinkholes(p, v, b) {
    const g = this.game, S = HAZARDS.sinkhole;
    const hole = this.sinkholes.find((s) => Math.hypot(b.x - s.x, b.z - s.z) < s.r * S.trigger);
    if (!hole) return;
    if (v) {
      // The car goes down; the tow truck brings it (and you) back to its spot.
      v.respawn();
      p.body.x = v.body.x; p.body.z = v.body.z;
      p.damage(S.damage * 0.5, g.bus);
      g.hud.toast(HE.hazards.sinkholeCar, 4000);
    } else {
      // Climb out on the far side, bruised.
      const dx = b.x - hole.x, dz = b.z - hole.z, d = Math.hypot(dx, dz) || 1;
      b.x = hole.x + (dx / d) * (hole.r + 2.5); b.z = hole.z + (dz / d) * (hole.r + 2.5);
      p.damage(S.damage, g.bus);
      g.hud.toast(HE.hazards.sinkhole, 4000);
    }
    g.bus.emit('hazard:sinkhole', { x: hole.x, z: hole.z });
  }
}
