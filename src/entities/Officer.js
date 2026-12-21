// @ts-check
import { CharacterBody } from '../physics/CharacterBody.js';
import { buildNpcRig, animateNpc, placeNpc } from '../render/npcRig.js';
import { SpeechBubble } from '../render/SpeechBubble.js';
import { NPC_LOOKS } from '../characters/protagonists.js';
import { approach, clamp } from '../core/math.js';
import { POLICE } from '../data/police.js';
import { HE, pick } from '../ui/strings.he.js';

/**
 * Someone in uniform on foot.
 *  - 'inspector' (★1): municipal inspector — slow, writes tickets.
 *  - 'officer' (★2+): police — fast enough to corner you, and arrests.
 * Chairs stun them; cars knock them over (both are serious crimes).
 */
const CONFIG = { stunTime: 4, downTime: 4.5, shoutEvery: 4, giveUp: 1.4 };

export class Officer {
  /** @param {'inspector'|'officer'} kind @param {number} x @param {number} z @param {import('three').Object3D} scene */
  constructor(kind, x, z, scene) {
    this.kind = kind;
    this.body = new CharacterBody(kind === 'inspector' ? POLICE.inspectorMove : POLICE.officerMove, x, z, 0);
    // Police in the pack's SWAT / soldier gear (navy), inspectors in hi-vis; procedural if the models are missing.
    this.rig = buildNpcRig(kind, kind === 'inspector' ? NPC_LOOKS.inspector : NPC_LOOKS.officer);
    scene.add(this.rig.root);
    this.bubble = new SpeechBubble(scene, 1.9);
    this.stunT = 0; this.downT = 0; this.fall = 0; this.phase = 0;
    this.shoutCd = Math.random() * 2;
    this.ticketCd = 0;
    this.stuckT = 0;
    this.sideStep = 0;
    this.sideSign = 1;
  }

  get x() { return this.body.x; }
  get z() { return this.body.z; }
  get y() { return this.body.y; }
  get radius() { return this.body.radius; }
  /** Out of action (stunned or knocked down). */
  get out() { return this.stunT > 0 || this.downT > 0; }

  stun() { this.stunT = CONFIG.stunTime; this.bubble.say(HE.speech.stunned, 2); }

  /** Hit by a car. @param {number} vx @param {number} vz */
  knock(vx, vz) {
    this.downT = CONFIG.downTime;
    this.body.vx = vx * 0.5; this.body.vz = vz * 0.5; this.body.vy = 4; this.body.grounded = false;
  }

  /**
   * Run at the target. Returns true when close enough to grab / ticket.
   * @param {number} dt @param {{x:number, z:number}} target @param {import('../physics/Colliders.js').Colliders} colliders
   */
  update(dt, target, colliders) {
    this.stunT = Math.max(0, this.stunT - dt);
    this.downT = Math.max(0, this.downT - dt);
    this.shoutCd -= dt; this.ticketCd -= dt;
    const b = this.body;
    if (this.out) {
      // Slide to a stop when knocked over.
      b.vx = approach(b.vx, 0, 8 * dt); b.vz = approach(b.vz, 0, 8 * dt);
      b.step(dt, { x: 0, z: 0 }, false, false, colliders);
      return false;
    }
    const dx = target.x - b.x, dz = target.z - b.z, d = Math.hypot(dx, dz);
    let mx = d > 0.6 ? dx / d : 0, mz = d > 0.6 ? dz / d : 0;
    // Bumped into a wall: sidestep for a moment.
    if (this.sideStep > 0) { this.sideStep -= dt; const s = this.sideSign; [mx, mz] = [mx - mz * s * 1.5, mz + mx * s * 1.5]; }
    const before = Math.hypot(b.vx, b.vz);
    b.step(dt, { x: mx, z: mz }, d > 4, false, colliders);
    if (d > 2 && before > 1 && b.speed < 0.6) this.stuckT += dt; else this.stuckT = 0;
    if (this.stuckT > 0.4) { this.sideStep = CONFIG.giveUp; this.sideSign = Math.random() < 0.5 ? -1 : 1; this.stuckT = 0; }
    if (d < 12 && this.shoutCd <= 0) {
      this.bubble.say(pick(this.kind === 'inspector' ? HE.speech.inspector : HE.speech.officer), 1.8);
      this.shoutCd = CONFIG.shoutEvery;
    }
    return d < (this.kind === 'inspector' ? POLICE.ticket.range : POLICE.bustRange);
  }

  /** @param {number} dt */
  sync(dt) {
    const b = this.body;
    this.fall = approach(this.fall, this.out ? 1 : 0, dt * (this.out ? 5 : 1.5));
    placeNpc(this.rig, b.x, b.y, b.z, b.angle, this.fall);
    this.phase += b.speed * dt * 2.3;
    animateNpc(this.rig, dt, { phase: this.phase, speed: b.speed, amount: clamp(b.speed / 6, 0, 1.1), airborne: !b.grounded, down: this.out });
    this.bubble.update(dt, b.x, b.y + 2.1, b.z);
  }

  dispose() {
    if (this.rig.isAsset) this.rig.dispose();
    else this.rig.root.removeFromParent();
    this.bubble.sprite.removeFromParent();
  }
}
