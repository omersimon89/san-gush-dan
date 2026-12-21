// @ts-check
import { buildNpcRig, animateNpc, placeNpc } from '../render/npcRig.js';
import { SpeechBubble } from '../render/SpeechBubble.js';
import { NPC_LOOKS } from '../characters/protagonists.js';
import { approach, damp, lerpAngle } from '../core/math.js';
import { HE, pick } from '../ui/strings.he.js';

/**
 * The security guard at the TAMA 38 site gate. While he's on duty an invisible checkpoint box
 * closes the gate. Three ways in: Daniel's courier bag (he waves couriers through),
 * a bribe (F, cheaper for Avi), or a plastic chair to the head (Hezi).
 */
const CONFIG = { walk: 3, talkRange: 4.5, talkCooldown: 3.5, courierRange: 8, notice: 9, radius: 0.4, courierReward: 5, courierRewardEvery: 60 };

export class Guard {
  /**
   * @param {{post:{x:number,z:number,angle:number}, aside:{x:number,z:number,angle:number}, gate:{minX:number,maxX:number,minZ:number,maxZ:number}}} spot
   * @param {import('three').Object3D} scene @param {import('../physics/Colliders.js').Colliders} colliders
   */
  constructor(spot, scene, colliders) {
    this.spot = spot;
    this.colliders = colliders;
    this.rig = buildNpcRig('guard', NPC_LOOKS.guard);
    scene.add(this.rig.root);
    this.bubble = new SpeechBubble(scene);
    this.x = spot.post.x; this.z = spot.post.z; this.angle = spot.post.angle;
    this.y = colliders.groundHeight(this.x, this.z);
    this.radius = CONFIG.radius;
    this.stunT = 0; this.bribeT = 0; this.talkCd = 0; this.rewardCd = 0;
    this.letCourier = false; this.speed = 0; this.phase = 0; this.fall = 0;
    this.box = colliders.addBox({ ...spot.gate, height: 2.5, tag: 'checkpoint' });
  }

  get stunned() { return this.stunT > 0; }
  get open() { return this.stunT > 0 || this.bribeT > 0 || this.letCourier; }
  get blocking() { return !this.open; }

  /** @param {number} t */
  stun(t) { this.stunT = t; this.bubble.say(HE.speech.stunned, t * 0.6); }

  /** @param {number} t */
  bribe(t) { this.bribeT = t; this.bubble.say(HE.speech.guardBribed, 2.5); }

  /**
   * @param {number} dt
   * @param {{ player: import('./Player.js').Player, bodies: {x:number,z:number,radius?:number}[],
   *   kombina: import('../systems/Kombina.js').Kombina, toast: (s:string) => void }} ctx
   */
  update(dt, ctx) {
    this.stunT = Math.max(0, this.stunT - dt);
    this.bribeT = Math.max(0, this.bribeT - dt);
    this.talkCd -= dt; this.rewardCd -= dt;
    const p = ctx.player, pb = p.vehicle ? p.vehicle.body : p.body;
    const d = Math.hypot(pb.x - this.spot.post.x, pb.z - this.spot.post.z);

    const wasCourier = this.letCourier;
    this.letCourier = p.stealth && d < CONFIG.courierRange;
    if (this.letCourier && !wasCourier && !this.stunned) {
      this.bubble.say(pick(HE.speech.guardCourier), 2);
      if (this.rewardCd <= 0) {
        ctx.kombina.earn(CONFIG.courierReward, 'stealth');
        ctx.toast(HE.toasts.stealthPass.replace('{n}', String(CONFIG.courierReward)));
        this.rewardCd = CONFIG.courierRewardEvery;
      }
    }

    // Open or close the checkpoint; never close it on top of someone.
    const has = this.colliders.hasBox(this.box);
    if (this.open && has) this.colliders.removeBox(this.box);
    if (!this.open && !has && !ctx.bodies.some((b) => this.#inGate(b))) this.colliders.addBox(this.box);

    if (!this.stunned) {
      const target = this.open ? this.spot.aside : this.spot.post;
      const dx = target.x - this.x, dz = target.z - this.z, dist = Math.hypot(dx, dz);
      this.speed = dist > 0.05 ? CONFIG.walk : 0;
      if (dist > 0.05) {
        const step = Math.min(dist, CONFIG.walk * dt);
        this.x += (dx / dist) * step; this.z += (dz / dist) * step;
        this.angle = lerpAngle(this.angle, Math.atan2(dz, dx), damp(10, dt));
      } else if (d < CONFIG.notice) {
        this.angle = lerpAngle(this.angle, Math.atan2(pb.z - this.z, pb.x - this.x), damp(6, dt));
      } else {
        this.angle = lerpAngle(this.angle, target.angle, damp(3, dt));
      }
      if (this.blocking && d < CONFIG.talkRange && this.talkCd <= 0) {
        this.bubble.say(pick(HE.speech.guardStop), 2);
        this.talkCd = CONFIG.talkCooldown;
      }
    } else {
      this.speed = 0;
    }
    this.y = this.colliders.groundHeight(this.x, this.z);
  }

  /** @param {{x:number, z:number, radius?:number}} b */
  #inGate(b) {
    const g = this.spot.gate, r = (b.radius ?? 1) + 0.1;
    return b.x > g.minX - r && b.x < g.maxX + r && b.z > g.minZ - r && b.z < g.maxZ + r;
  }

  /** @param {number} dt */
  sync(dt) {
    this.fall = approach(this.fall, this.stunned ? 1 : 0, dt * (this.stunned ? 5 : 1.5));
    placeNpc(this.rig, this.x, this.y, this.z, this.angle, this.fall);
    this.phase += this.speed * dt * 2.3;
    animateNpc(this.rig, dt, { phase: this.phase, speed: this.speed, amount: this.speed / 6, down: this.stunned });
    this.bubble.update(dt, this.x, this.y + 2.1, this.z);
  }
}
