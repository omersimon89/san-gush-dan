// @ts-check
import { buildNpcRig, animateNpc, placeNpc } from '../render/npcRig.js';
import { SpeechBubble } from '../render/SpeechBubble.js';
import { approach, damp, lerpAngle } from '../core/math.js';
import { KING } from '../data/events.js';
import { MONEY } from '../data/economy.js';
import { PERSON_ANIM } from '../data/assets.js';
import { HE, pick } from '../ui/strings.he.js';

/** The procedural stand-in if the King model didn't load: gold and royal blue. */
const KING_LOOK = { skin: '#d9a877', hair: '#e8e8e8', shirt: '#2a4fa8', pants: '#5a3a1a', shoes: '#3a2a12', accent: '#e8b923', sunglasses: true, belly: 0.15, sleeves: true };

/**
 * שרשר המלך — a rare encounter. Now and then (never while wanted) the King appears on a sidewalk near you, out of
 * sight, and strolls along it for a while, holding court. Walk up and press F: he blesses you with Kombina, waves,
 * and leaves. Hit him with a car and he goes down, gets up offended, and is gone.
 */
export class KingEncounter {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.rig = buildNpcRig('king', KING_LOOK);
    this.rig.root.visible = false;
    game.renderer.scene.add(this.rig.root);
    this.bubble = new SpeechBubble(game.renderer.scene, 1.9);
    this.active = false;
    this.nextT = KING.firstAfter;
    /** @type {any} walking-line position (ai/Sidewalks) */
    this.w = null;
    this.x = 0; this.z = 0; this.y = 0; this.angle = 0; this.face = 0;
    this.lifeT = 0; this.lineT = 0; this.greetT = 0; this.downT = 0; this.fall = 0; this.phase = 0;
    this.greeted = false;
  }

  /** Can the active player greet him right now (for the F prompt)? */
  canGreet() {
    const p = this.game.crew.active;
    return this.active && !this.greeted && this.downT <= 0 && !p.vehicle && !p.down
      && Math.hypot(p.body.x - this.x, p.body.z - this.z) < KING.talkRange;
  }

  /** F next to the King. Returns true when it was used. */
  greet() {
    if (!this.canGreet()) return false;
    const g = this.game;
    this.greeted = true;
    this.greetT = KING.leaveAfterGreet;
    g.kombina.earn(KING.reward, 'king');
    g.wallet.earn(MONEY.king, 'king');
    g.hud.toast(HE.toasts2.kingBlessing.replace('{n}', String(KING.reward)).replace('{m}', String(MONEY.king)), 4000);
    this.bubble.say(pick(HE.king.greet), 3);
    return true;
  }

  /** Bring him in now (debug / tests). @returns {boolean} whether he found a spot */
  summon() { return this.#spawn(false); }

  /** @param {boolean} [hidden] only where the player can't see the spot */
  #spawn(hidden = true) {
    const g = this.game, f = g.focus;
    let w = null;
    for (let k = 0; k < 4 && !w; k++) w = g.pedestrians.spotNear(f, KING.spawnMin, KING.spawnMax, hidden);
    if (!w) return false;
    this.w = w;
    const p = g.pedestrians.walks.pos(w);
    this.x = p.x; this.z = p.z; this.angle = this.face = g.pedestrians.walks.heading(w);
    this.active = true; this.greeted = false;
    this.lifeT = KING.life; this.lineT = 2; this.greetT = 0; this.downT = 0; this.fall = 0;
    this.rig.root.visible = true;
    g.hud.toast(HE.toasts2.kingAppears, 4500);
    return true;
  }

  #leave(text) {
    this.active = false;
    this.rig.root.visible = false;
    this.bubble.time = 0; this.bubble.sprite.visible = false;
    this.nextT = KING.every[0] + Math.random() * (KING.every[1] - KING.every[0]);
    if (text) this.game.hud.toast(text);
  }

  /** @param {number} dt */
  update(dt) {
    const g = this.game;
    if (!this.active) {
      if ((this.nextT -= dt) > 0) return;
      if (g.wanted.stars > 0 || Math.random() > KING.chance || !this.#spawn()) this.nextT = KING.every[0];
      return;
    }
    const p = g.crew.active, src = p.vehicle ? p.vehicle.body : p.body;
    const d = Math.hypot(src.x - this.x, src.z - this.z);
    this.lifeT -= dt;
    if (this.greetT > 0 && (this.greetT -= dt) <= 0) return this.#leave(HE.toasts2.kingLeaves);
    if ((this.lifeT <= 0 && d > KING.spawnMin) || d > KING.despawnFar) return this.#leave('');
    if (this.downT > 0) {
      if ((this.downT -= dt) <= 0) { this.bubble.say(pick(HE.king.angry), 2.5); this.greetT = 2.5; this.greeted = true; }
    } else if (this.greetT <= 0) {
      // Strolling his sidewalk; he stops to hold court when someone is close.
      if (d > KING.talkRange * 1.5) g.pedestrians.walks.advance(this.w, KING.walk * dt, 0.35, Math.random);
      const pos = g.pedestrians.walks.pos(this.w);
      this.x = pos.x; this.z = pos.z;
      this.angle = d < KING.talkRange * 2 ? Math.atan2(src.z - this.z, src.x - this.x) : g.pedestrians.walks.heading(this.w);
      if ((this.lineT -= dt) <= 0 && d < 25) { this.bubble.say(pick(HE.king.lines), 3); this.lineT = KING.lineEvery; }
    } else {
      this.angle = Math.atan2(src.z - this.z, src.x - this.x);
    }
    this.y = g.colliders.groundHeight(this.x, this.z);
    this.#cars();
  }

  /** Cars knock the King over (a crime like any pedestrian hit). */
  #cars() {
    if (this.downT > 0) return;
    for (const v of this.game.vehicles) {
      const b = v.body;
      if (Math.hypot(b.vx, b.vz) < KING.hitSpeed) continue;
      if (!b.circles().some((c) => Math.hypot(c.x - this.x, c.z - this.z) < c.r + 0.4)) continue;
      this.downT = KING.downTime;
      this.game.bus.emit('ped:hit', { by: 'vehicle', vehicle: v, x: this.x, z: this.z });
      if (v.driver) this.game.hud.toast(HE.toasts2.kingHit);
      return;
    }
  }

  /** @param {number} dt */
  sync(dt) {
    if (!this.active) return;
    this.face = lerpAngle(this.face, this.angle, damp(8, dt));
    const down = this.downT > 0;
    this.fall = approach(this.fall, down ? 1 : 0, dt * (down ? 6 : 1.8));
    placeNpc(this.rig, this.x, this.y, this.z, this.face, this.fall);
    const walking = !down && this.greetT <= 0 && Math.hypot(this.game.focus.x - this.x, this.game.focus.z - this.z) > KING.talkRange * 1.5;
    const speed = walking ? KING.walk : 0;
    this.phase += speed * dt * 2.3;
    if (this.rig.isAsset && this.greeted && !down && this.greetT > 0) this.rig.animate(dt, { mode: 'gesture', speed: 0, clip: PERSON_ANIM.wave });
    else animateNpc(this.rig, dt, { phase: this.phase, speed, amount: speed / 6, down });
    this.bubble.update(dt, this.x, this.y + 2.2, this.z);
  }
}
