// @ts-check
import { Sidewalks } from '../ai/Sidewalks.js';
import { Crowd } from '../render/Crowd.js';
import { PackCrowd } from '../render/PackCrowd.js';
import { SpeechBubble } from '../render/SpeechBubble.js';
import { approach, damp, lerpAngle } from '../core/math.js';
import { PEDESTRIANS } from '../data/police.js';
import { HE, pick } from '../ui/strings.he.js';

/**
 * Tel Avivians on the sidewalks. They stroll, cross on the crosswalks (into traffic, naturally),
 * run from trouble, get knocked over by cars and chairs — and always get back up, furious.
 * Emits 'ped:hit' { by: 'vehicle'|'chair', vehicle?, x, z }.
 */
export class Pedestrians {
  /** @param {any} game */
  constructor(game) {
    const P = PEDESTRIANS;
    this.game = game;
    this.walks = new Sidewalks(game.layout, P.curbOffset);
    // The Men / Women pack models (own outfit per person) if they loaded, else the instanced low-poly crowd.
    this.crowd = PackCrowd.available() ? new PackCrowd(game.renderer.scene, P.count, game.focus) : new Crowd(game.renderer.scene, P.count);
    this.bubbles = Array.from({ length: 3 }, () => new SpeechBubble(game.renderer.scene, 1.6));
    this.bubbleI = 0;
    this.recycleCd = 0;
    const r = (list) => list[Math.floor(Math.random() * list.length)];
    this.peds = Array.from({ length: P.count }, (_, i) => {
      const w = this.spotNear(game.focus, 0, P.recycleMax, false) ?? this.walks.random(Math.random);
      const p = this.walks.pos(w);
      this.crowd.setLook(i, { skin: r(P.skins), hair: r(P.hair), shirt: r(P.shirts), pants: r(P.pants) });
      return {
        i, w, x: p.x, z: p.z, y: 0, angle: this.walks.heading(w), speed: P.walk * (0.85 + Math.random() * 0.3),
        mode: /** @type {'walk'|'flee'|'down'} */ ('walk'), t: 0, phase: Math.random() * 6, ox: 0, oz: 0, vx: 0, vz: 0, fall: 0, waitT: 0, bubble: null,
      };
    });
  }

  /** Visit every pedestrian who's on their feet. @param {(x:number, z:number) => void} fn */
  forEachStanding(fn) { for (const p of this.peds) if (p.mode !== 'down') fn(p.x, p.z); }

  /** Everyone near (x, z) runs. */
  panic(x, z, radius = PEDESTRIANS.fleeRadius) {
    for (const p of this.peds) {
      if (p.mode === 'down' || Math.hypot(p.x - x, p.z - z) > radius) continue;
      this.#flee(p, x, z);
    }
  }

  #flee(p, x, z) {
    const L = this.walks.lines[p.w.line];
    const along = L.axis === 'z' ? p.z - z : p.x - x;
    p.w.dir = along >= 0 ? 1 : -1;
    p.mode = 'flee';
    p.t = PEDESTRIANS.fleeTime;
    if (Math.random() < 0.3) this.#say(p, pick(HE.speech.pedPanic));
  }

  /** Knock a pedestrian over. */
  #knock(p, vx, vz, by, vehicle = null) {
    p.mode = 'down';
    p.t = PEDESTRIANS.downTime;
    p.vx = vx * 0.6; p.vz = vz * 0.6;
    this.game.bus.emit('ped:hit', { by, vehicle, x: p.x, z: p.z });
    this.panic(p.x, p.z);
  }

  /** Keep a walking crew member from passing through people. @param {{x:number, z:number, radius:number}} body */
  pushOut(body) {
    for (const p of this.peds) {
      if (p.mode === 'down') continue;
      const dx = body.x - p.x, dz = body.z - p.z, d = Math.hypot(dx, dz), min = body.radius + PEDESTRIANS.radius;
      if (!(d < min) || d < 1e-6) continue; // also skips NaN
      body.x += (dx / d) * (min - d);
      body.z += (dz / d) * (min - d);
    }
  }

  /** A weapon knocks someone over (they get back up). @param {any} p one of this.peds */
  weaponHit(p, vx, vz) { if (p.mode !== 'down') this.#knock(p, vx, vz, 'weapon'); }

  /** A flying chair at (x, y, z): did it hit someone? @param {{x:number, y:number, z:number, vx:number, vz:number}} c */
  chairHit(c) {
    for (const p of this.peds) {
      if (p.mode === 'down' || c.y > p.y + 1.9 || Math.hypot(p.x - c.x, p.z - c.z) > 0.6) continue;
      this.#knock(p, c.vx * 0.3, c.vz * 0.3, 'chair');
      return true;
    }
    return false;
  }

  /** A sidewalk spot at distance [min, max] from `f` (optionally out of its sight). */
  spotNear(f, min, max, hidden) {
    for (let k = 0; k < 16; k++) {
      const w = this.walks.random(Math.random), p = this.walks.pos(w), d = Math.hypot(p.x - f.x, p.z - f.z);
      if (d < min || d > max) continue;
      if (hidden && d < 70 && this.game.colliders.segmentClearFraction(f.x, 1.6, f.z, p.x, 1.4, p.z) === 1) continue;
      return w;
    }
    return null;
  }

  /** People far from the action reappear on a sidewalk near it (the map is big; the crowd isn't). */
  #recycle(dt) {
    const P = PEDESTRIANS, f = this.game.focus;
    if ((this.recycleCd -= dt) > 0) return;
    this.recycleCd = 0.25;
    const p = this.peds.find((q) => q.mode !== 'down' && Math.hypot(q.x - f.x, q.z - f.z) > P.recycleFar);
    const w = p && this.spotNear(f, P.recycleMin, P.recycleMax, true);
    if (!p || !w) return;
    p.w = w; p.mode = 'walk'; p.ox = p.oz = 0; p.fall = 0;
  }

  /** @param {number} dt */
  update(dt) {
    const g = this.game, P = PEDESTRIANS;
    this.#recycle(dt);
    for (const p of this.peds) {
      if (p.mode === 'down') {
        p.t -= dt;
        p.ox += p.vx * dt; p.oz += p.vz * dt;
        p.vx = approach(p.vx, 0, 10 * dt); p.vz = approach(p.vz, 0, 10 * dt);
        if (p.t <= 0) { p.mode = 'walk'; if (Math.random() < 0.6) this.#say(p, pick(HE.speech.pedAngry)); }
      } else {
        // Drift back onto the walking line after a fall.
        p.ox = approach(p.ox, 0, 1.5 * dt); p.oz = approach(p.oz, 0, 1.5 * dt);
        const fleeing = p.mode === 'flee';
        if (fleeing && (p.t -= dt) <= 0) p.mode = 'walk';
        const speed = fleeing ? P.run : p.speed;
        if (this.#blocked(p)) {
          p.waitT += dt;
          if (p.waitT > 2) { p.w.dir *= -1; p.waitT = 0; }
        } else {
          p.waitT = 0;
          this.walks.advance(p.w, speed * dt, P.turnChance, Math.random);
          p.phase += speed * dt * 2.3;
        }
        p.moving = p.waitT === 0;
        if (Math.random() < P.chatterChance * dt * 60 * 0.02) this.#say(p, pick(HE.speech.pedChatter));
      }
      const pos = this.walks.pos(p.w);
      p.x = pos.x + p.ox; p.z = pos.z + p.oz;
      p.y = g.colliders.groundHeight(p.x, p.z);
      if (p.mode !== 'down') p.angle = this.walks.heading(p.w);
      this.#vehicles(p);
    }
  }

  /** Something solid right in front (a parked car, a person)? */
  #blocked(p) {
    const hx = Math.cos(p.angle), hz = Math.sin(p.angle);
    for (const v of this.game.vehicles) {
      for (const c of v.body.circles()) {
        const dx = c.x - p.x, dz = c.z - p.z, f = dx * hx + dz * hz;
        if (f > 0 && f < c.r + 1.2 && Math.abs(-dx * hz + dz * hx) < c.r + 0.4) return true;
      }
    }
    for (const pl of this.game.crew.players) {
      if (pl.vehicle || pl.down) continue;
      const dx = pl.body.x - p.x, dz = pl.body.z - p.z, f = dx * hx + dz * hz;
      if (f > 0 && f < 1.1 && Math.abs(-dx * hz + dz * hx) < 0.6) return true;
    }
    return false;
  }

  /** Cars hitting this pedestrian. */
  #vehicles(p) {
    if (p.mode === 'down') return;
    for (const v of this.game.vehicles) {
      const b = v.body, speed = Math.hypot(b.vx, b.vz);
      if (!b.circles().some((c) => Math.hypot(c.x - p.x, c.z - p.z) < c.r + PEDESTRIANS.radius)) continue;
      if (speed > PEDESTRIANS.hitSpeed) { this.#knock(p, b.vx, b.vz, 'vehicle', v); return; }
      if (speed > 1.5) this.#flee(p, b.x, b.z);
    }
  }

  #say(p, text) {
    const b = this.bubbles[this.bubbleI++ % this.bubbles.length];
    b.say(text, 1.6);
    b.anchor = p;
  }

  /** @param {number} dt */
  sync(dt) {
    for (const p of this.peds) {
      p.fall = approach(p.fall, p.mode === 'down' ? 1 : 0, dt * (p.mode === 'down' ? 6 : 1.8));
      const speed = p.moving && p.mode !== 'down' ? (p.mode === 'flee' ? PEDESTRIANS.run : p.speed) : 0;
      // Turn smoothly at corners and when turning back (the walking line flips the heading in one step).
      p.face = p.face === undefined ? p.angle : lerpAngle(p.face, p.angle, damp(PEDESTRIANS.turnRate, dt));
      // The low-poly fallback's leg swing eases in and out instead of snapping between standing and walking.
      p.amt = approach(p.amt ?? 0, p.moving && p.mode !== 'down' ? (p.mode === 'flee' ? 1 : 0.45) : 0, dt * 3);
      this.crowd.pose(p.i, {
        x: p.x, y: p.y, z: p.z, angle: p.face, phase: p.phase, amount: p.amt, fall: p.fall,
        speed, down: p.mode === 'down', dt,
      });
    }
    this.crowd.commit();
    for (const b of this.bubbles) if (b.anchor) b.update(dt, b.anchor.x, b.anchor.y + 2, b.anchor.z);
  }
}
