// @ts-check
import * as THREE from 'three';
import { Crowd } from '../../render/Crowd.js';
import { AssetRig } from '../../render/models/assetPersonModel.js';
import { randomOutfit, npcModels } from '../../render/npcRig.js';
import { SpeechBubble } from '../../render/SpeechBubble.js';
import { textTexture } from '../../render/materials.js';
import { QueueLine } from '../queueLine.js';
import { EVENTS } from '../../data/events.js';
import { PEDESTRIANS } from '../../data/police.js';
import { PERSON_ANIM } from '../../data/assets.js';
import { approach, lerpAngle } from '../../core/math.js';
import { HE, pick } from '../../ui/strings.he.js';

/**
 * Viral Pastry Queue: a trendy bakery posts one video and a line forms, spilling off the sidewalk into the street.
 * The people are real animated NPCs (pack models; the instanced Crowd only if the models didn't load). The line
 * moves: every few seconds the front one is served, waves, walks off with the box, then gets back in line at the end
 * (it's that good). While waiting they fidget, turn to look around and complain. Walk into one: they stagger and tell
 * you off. Knock one over (weapons): they fall, get up angry and lose their place. Cars can't get through
 * (vehicle-only collider); on foot you can blend in, and the police lose you.
 *
 * @typedef {{id:number, rig:any, x:number, z:number, angle:number, speed:number, state:'queue'|'leave'|'return'|'down',
 *   t:number, gestureT:number, fidgetT:number, look:number, pushCd:number, tx:number, tz:number}} Queuer
 */
export class PastryQueue {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.key = 'pastry';
    this.built = false;
    /** @type {Queuer[]} */
    this.people = [];
    /** @type {any[]} */
    this.boxes = [];
    this.zone = null;
    this.hiddenToast = 0;
  }

  #build() {
    const C = EVENTS.pastry, scene = this.game.renderer.scene, models = npcModels('pedestrians');
    this.rigs = models.length
      ? Array.from({ length: C.people }, () => {
        const rig = new AssetRig(models[Math.floor(Math.random() * models.length)], { accent: '#ffffff' }, { outfit: randomOutfit() });
        rig.hand.visible = false;
        rig.root.visible = false;
        scene.add(rig.root);
        return rig;
      })
      : null;
    if (!this.rigs) { // fallback: the instanced low-poly crowd
      const P = PEDESTRIANS, r = (l) => l[Math.floor(Math.random() * l.length)];
      this.crowd = new Crowd(scene, C.people);
      for (let i = 0; i < C.people; i++) this.crowd.setLook(i, { skin: r(P.skins), hair: r(P.hair), shirt: r(P.shirts), pants: r(P.pants) });
      this.crowd.setVisible(false);
    }
    this.bubbles = Array.from({ length: 3 }, () => new SpeechBubble(scene, 1.6));
    const tex = textTexture({ w: 512, h: 128, bg: '#f7d6e0', fg: '#8a1c4a', border: '#8a1c4a', lines: [{ text: HE.world.bakery, size: 60, y: 0.55 }] });
    this.sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
    this.sign.scale.set(4, 1, 1);
    scene.add(this.sign);
    this.built = true;
  }

  start() {
    if (!this.built) this.#build();
    const g = this.game, C = EVENTS.pastry, f = g.focus;
    const bk = [...g.layout.bakeries].sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0];
    const road = g.layout.roads.find((r) => r.key === bk.road);
    this.line = new QueueLine(C.line);
    // Queue coordinates → world: `along` runs down the street from the bakery door, `across` out toward the road.
    const alongZ = road.axis === 'z';
    this.frame = { alongZ, a0: alongZ ? bk.z : bk.x, perp: alongZ ? bk.x : bk.z, side: bk.side };
    this.people = [];
    for (let i = 0; i < C.people; i++) {
      const s = this.#world(this.line.slot(i));
      this.people.push({ id: i, rig: this.rigs?.[i] ?? null, x: s.x, z: s.z, angle: this.#faceDoor(), speed: 0, state: 'queue', t: 0,
        gestureT: 0, fidgetT: C.fidget[0] + Math.random() * C.fidget[1], look: 0, pushCd: 0, tx: s.x, tz: s.z });
      this.line.join(i);
    }
    // The queue's footprint (the longest it gets): blocks cars, hides people on foot.
    const len = this.line.span(C.people) + 1, across = (C.line.rows - 1) * C.line.rowStep;
    const pA = [this.frame.perp, this.frame.perp - bk.side * across].sort((x, y) => x - y);
    const a = this.frame.a0;
    const rect = alongZ ? { minX: pA[0] - 0.4, maxX: pA[1] + 0.4, minZ: a + 0.5, maxZ: a + len } : { minX: a + 0.5, maxX: a + len, minZ: pA[0] - 0.4, maxZ: pA[1] + 0.4 };
    this.zone = rect;
    this.boxes = [g.colliders.addBox({ ...rect, height: 1.8, only: 'vehicle', tag: 'queue' })];
    this.sign.position.set(bk.x, 4.2, bk.z);
    this.sign.visible = true;
    for (const r of this.rigs ?? []) r.root.visible = true;
    this.crowd?.setVisible(true);
    this.chatCd = 1;
    g.hud.toast(HE.events.pastry.start, 6000);
  }

  end() {
    const g = this.game;
    for (const b of this.boxes) g.colliders.removeBox(b);
    this.boxes = [];
    this.zone = null;
    this.people = [];
    for (const r of this.rigs ?? []) r.root.visible = false;
    this.crowd?.setVisible(false);
    this.sign.visible = false;
    for (const b of this.bubbles) b.say('', 0);
    g.hud.toast(HE.events.pastry.end, 4500);
  }

  /** @param {{along:number, across:number}} q */
  #world(q) {
    const F = this.frame, along = F.a0 + q.along, across = F.perp - F.side * q.across;
    return F.alongZ ? { x: across, z: along } : { x: along, z: across };
  }

  #faceDoor() { return this.frame.alongZ ? -Math.PI / 2 : Math.PI; }

  /** Is a body on foot blending into the queue? @param {{x:number, z:number, onFoot:boolean}} t */
  hides(t) {
    const z = this.zone, d = EVENTS.pastry.hideDist;
    return !!z && t.onFoot && t.x > z.minX - d && t.x < z.maxX + d && t.z > z.minZ - d && t.z < z.maxZ + d;
  }

  /** @param {{x:number, z:number}[]} out */
  obstacles(out) { for (const p of this.people) if (p.state !== 'down') out.push({ x: p.x, z: p.z }); }

  /** Weapon targets (systems/weaponHits.js). */
  targets() { return this.people.filter((p) => p.state !== 'down').map((p) => ({ kind: 'queuer', obj: p, x: p.x, y: 0, z: p.z, r: 0.4, h: 1.8 })); }

  /** A weapon hit: blinded ones just complain; anything else knocks them over (they lose their place). */
  hit(p, dir, push, blind) {
    if (blind) { this.#say(p, HE.queue.hit); p.gestureT = 1.2; return; }
    this.line.remove(p.id);
    p.state = 'down'; p.t = EVENTS.pastry.downTime; p.speed = 0;
    p.x += dir.x * Math.min(1.5, push * 0.08); p.z += dir.z * Math.min(1.5, push * 0.08);
    this.game.wanted.crime('queueHit', true);
  }

  #say(p, lines) {
    const b = this.bubbles.find((q) => !q.anchor || q.anchor === p) ?? this.bubbles[Math.floor(Math.random() * this.bubbles.length)];
    b.anchor = p;
    b.say(pick(lines), 2.4);
  }

  /** @param {number} dt */
  update(dt) {
    const g = this.game, f = g.focus, C = EVENTS.pastry;
    if (!this.zone) return;
    this.chatCd -= dt;
    this.hiddenToast -= dt;
    const served = this.line.update(dt);
    if (served != null) {
      const p = this.people[served], away = this.#world({ along: this.line.span(C.people) * 0.2 - C.leaveDist, across: -1.2 });
      p.state = 'leave'; p.tx = away.x; p.tz = away.z; p.gestureT = 1.4;
      if (Math.hypot(p.x - f.x, p.z - f.z) < 40) this.#say(p, HE.queue.served);
    }
    if (this.chatCd <= 0) {
      this.chatCd = C.chatterEvery * (0.6 + Math.random());
      const p = this.people[Math.floor(Math.random() * this.people.length)];
      if (p.state === 'queue' && Math.hypot(p.x - f.x, p.z - f.z) < 40) this.#say(p, Math.random() < 0.5 ? HE.queue.impatient : HE.events.pastry.chatter);
    }
    const me = g.crew.active, mb = me.body, onFoot = !me.vehicle && !me.down;
    for (const p of this.people) this.#step(p, dt, onFoot ? mb : null);
    const t = g.police.target();
    if (g.wanted.stars > 0 && this.hides(t) && this.hiddenToast <= 0) { this.hiddenToast = 30; g.hud.toast(HE.events.pastry.hidden); }
  }

  /** One person: walk to their slot (or away, or back to the end), fidget, react to being pushed. */
  #step(p, dt, body) {
    const C = EVENTS.pastry;
    p.gestureT = Math.max(0, p.gestureT - dt);
    p.pushCd = Math.max(0, p.pushCd - dt);
    if (p.state === 'down') {
      if ((p.t -= dt) <= 0) { p.state = 'return'; this.#say(p, HE.queue.hit); }
      return;
    }
    if (p.state === 'queue') { const s = this.#world(this.line.slot(this.line.slotOf(p.id))); p.tx = s.x; p.tz = s.z; }
    if (p.state === 'return') { const s = this.#world(this.line.slot(this.line.length)); p.tx = s.x; p.tz = s.z; }
    const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
    let want = 0;
    if (d > C.arrive) {
      want = p.state === 'queue' && d < 1.2 ? C.shuffle : C.walk;
      p.angle = lerpAngle(p.angle, Math.atan2(dz, dx), Math.min(1, dt * 6));
    } else if (p.state === 'leave') {
      p.state = 'return';
      if (Math.random() < 0.3) this.#say(p, HE.queue.join);
    } else if (p.state === 'return') {
      p.state = 'queue'; this.line.join(p.id);
    } else {
      // Waiting: face the door, now and then look around (impatience).
      if ((p.fidgetT -= dt) <= 0) { p.fidgetT = C.fidget[0] + Math.random() * C.fidget[1]; p.look = (Math.random() - 0.5) * 2.4; }
      p.look = approach(p.look, 0, dt * 0.25);
      p.angle = lerpAngle(p.angle, this.#faceDoor() + p.look, Math.min(1, dt * 2));
    }
    if (p.gestureT > 0) want = 0; // waving / staggering: stand still for it
    p.speed = approach(p.speed, Math.min(want, d / Math.max(dt, 1e-3)), dt * 4);
    if (p.speed > 0.01) { p.x += Math.cos(p.angle) * p.speed * dt; p.z += Math.sin(p.angle) * p.speed * dt; }
    // Pushed by the player walking through: stagger, step aside, tell them off.
    if (body) {
      const ox = p.x - body.x, oz = p.z - body.z, od = Math.hypot(ox, oz);
      if (od < C.pushR && od > 1e-3) {
        const k = (C.pushR - od) / od;
        p.x += ox * k * 0.5; p.z += oz * k * 0.5;
        if (p.pushCd <= 0 && Math.hypot(body.vx ?? 0, body.vz ?? 0) > 1) {
          p.pushCd = C.pushCd; p.gestureT = 0.9;
          p.x += (ox / od) * C.pushMove; p.z += (oz / od) * C.pushMove;
          this.#say(p, HE.queue.pushed);
          p.angle = Math.atan2(-oz, -ox); // turn to glare
        }
      }
    }
  }

  hudMeter() { return { label: HE.events.pastry.meter, value: this.line ? this.line.length / EVENTS.pastry.people : 0 }; }

  mood() { return { sunset: 0, rain: 0 }; }

  /** @param {number} dt */
  sync(dt) {
    if (!this.built || !this.zone) return;
    const g = this.game, f = g.focus, C = EVENTS.pastry, y = (x, z) => g.colliders.groundHeight(x, z);
    this.people.forEach((p, i) => {
      const py = y(p.x, p.z);
      if (p.rig) {
        p.rig.root.position.set(p.x, py, p.z);
        p.rig.root.rotation.set(0, -p.angle, 0);
        if (Math.hypot(p.x - f.x, p.z - f.z) > C.animRange) return; // far away: hold the pose
        if (p.state === 'down') p.rig.animate(dt, { mode: 'down', speed: 0 });
        else if (p.gestureT > 0 && p.speed < 0.2) p.rig.animate(dt, { mode: 'gesture', speed: 0, clip: p.state === 'leave' ? PERSON_ANIM.wave : PERSON_ANIM.hit });
        else p.rig.animate(dt, { mode: 'move', speed: p.speed });
      } else {
        const ph = (p.ph = (p.ph ?? Math.random() * 6) + dt * 0.6);
        this.crowd?.pose(i, { x: p.x, y: py, z: p.z, angle: p.angle, phase: ph * 2 + p.speed * 4, amount: p.speed > 0.1 ? 0.6 : 0.12, fall: p.state === 'down' ? 1 : 0 });
      }
    });
    this.crowd?.commit();
    for (const b of this.bubbles) if (b.anchor) b.update(dt, b.anchor.x, 2.3, b.anchor.z);
  }
}
