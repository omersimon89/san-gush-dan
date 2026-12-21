// @ts-check
import { buildInteriors, interiorAt } from '../world/layout/interiors.js';
import { buildInteriorModel, buildDoorModel } from '../world/interiorModels.js';
import { AssetRig } from '../render/models/assetPersonModel.js';
import { randomOutfit, npcModels } from '../render/npcRig.js';
import { INTERIOR, DECOR } from '../data/interiors.js';
import { HE, fill, pick } from '../ui/strings.he.js';
import { approach, lerpAngle } from '../core/math.js';

/**
 * Enterable malls and the café. The interiors are walled rooms built east of the map (their own floors, walls,
 * gallery and escalators in the collision world, which treats them as "free zones" outside the map bounds).
 * A door on the real building takes you in (F, on foot, not while wanted): fade to black, move, fade back.
 * Inside, F at the entrance takes you back to the street. Shoppers and staff are created the first time you
 * go in and only move while you're there. Being inside is just "standing in an interior's rectangle".
 */
const CONFIG = { shopperSpeed: [0.9, 1.5], pause: [1, 5], radius: 0.35, arrive: 0.6 };

export class Interiors {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.list = buildInteriors();
    const col = game.colliders;
    for (const L of this.list) {
      for (const s of L.solids) col.addBox({ minX: s.minX, maxX: s.maxX, minZ: s.minZ, maxZ: s.maxZ, height: s.height });
      for (const p of L.pads) col.addPad(p);
      col.addFreeZone({ minX: L.rect.minX - 2, maxX: L.rect.maxX + 2, minZ: L.rect.minZ - 2, maxZ: L.rect.maxZ + 2 });
      /** @type {any} */ (L).group = buildInteriorModel(game.renderer.scene, L);
      /** @type {any} */ (L).group.visible = false;
      buildDoorModel(game.renderer.scene, L.door, col.groundHeight(L.door.x, L.door.z));
      const G = L.spec.gate?.door;
      if (G) buildDoorModel(game.renderer.scene, G, col.groundHeight(G.x, G.z));
    }
    /** @type {{t:number, to:{x:number, z:number, angle:number}, moved:boolean, enter:any} | null} */
    this.trans = null;
    /** @type {Map<string, {rig:AssetRig, x:number, z:number, y:number, level:number, angle:number, tx:number, tz:number, speed:number, wait:number, staff:boolean}[]>} */
    this.people = new Map();
    this.current = null;
    game.cameraRig.ceilingAt = (x, z) => interiorAt(this.list, x, z)?.h ?? null;
  }

  /** The interior the active player is standing in (or null). */
  get inside() { return this.current; }

  #body() { const p = this.game.crew.active; return p.vehicle ? p.vehicle.body : p.body; }

  /** The outside door the active player is next to (on foot), or null. */
  #nearDoor() {
    const p = this.game.crew.active;
    if (p.vehicle) return null;
    return this.list.find((L) => Math.hypot(p.body.x - L.door.x, p.body.z - L.door.z) < INTERIOR.enterRange) ?? null;
  }

  /** Standing at the entrance of the interior you're in? */
  #atExit() {
    const L = this.current, b = this.#body();
    return L && Math.hypot(b.x - L.exit.x, b.z - L.exit.z) < INTERIOR.exitRange && b.y < 0.5 ? L : null;
  }

  /** Terminal 3's boarding gate: inside, at the gate (→ the apron); outside, at its door on the apron (→ back in). */
  #atGate() {
    const L = this.current, b = this.#body();
    return L?.gateExit && Math.hypot(b.x - L.gateExit.x, b.z - L.gateExit.z) < INTERIOR.exitRange && b.y < 0.5 ? L : null;
  }

  #nearGateDoor() {
    const p = this.game.crew.active;
    if (p.vehicle) return null;
    return this.list.find((L) => L.spec.gate && Math.hypot(p.body.x - L.spec.gate.door.x, p.body.z - L.spec.gate.door.z) < INTERIOR.enterRange) ?? null;
  }

  /** The F prompt, if any. */
  prompt() {
    if (this.trans) return '';
    if (this.#atExit()) return HE.interiors.exit;
    if (this.#atGate()) return HE.toasts3.boardingGate;
    if (this.#nearGateDoor()) return HE.toasts3.backToTerminal;
    const L = this.#nearDoor();
    return L ? fill(HE.interiors.enter, { name: HE.interiors.names[L.key] }) : '';
  }

  /** F: go in or out. Returns true when F was used here (even if the guard said no). */
  tryUse() {
    if (this.trans) return true;
    const out = this.#atExit();
    if (out) {
      const d = out.door, s = INTERIOR.outStep;
      this.trans = { t: 0, to: { x: d.x + Math.cos(d.out) * s, z: d.z + Math.sin(d.out) * s, angle: d.out }, moved: false, enter: null };
      return true;
    }
    // The boarding gate: out onto the apron (that's airside: Airside.js raises ★★★★★), and back in.
    const gate = this.#atGate();
    if (gate) {
      const d = gate.spec.gate.door, s = INTERIOR.outStep;
      this.trans = { t: 0, to: { x: d.x + Math.cos(d.out) * s, z: d.z + Math.sin(d.out) * s, angle: d.out }, moved: false, enter: null };
      return true;
    }
    const back = this.#nearGateDoor();
    if (back && this.game.wanted.stars > 0) { this.game.hud.toast(HE.interiors.wanted, 3000); return true; }
    if (back) { this.trans = { t: 0, to: { ...back.gateInside }, moved: false, enter: back }; return true; }
    const L = this.#nearDoor();
    if (!L) return false;
    if (this.game.wanted.stars > 0) { this.game.hud.toast(HE.interiors.wanted, 3000); return true; }
    this.trans = { t: 0, to: { ...L.inside }, moved: false, enter: L };
    return true;
  }

  /** @param {number} dt */
  update(dt) {
    const g = this.game, F = INTERIOR.fade;
    if (this.trans) {
      const tr = this.trans;
      tr.t += dt;
      if (!tr.moved && tr.t >= F) { this.#move(tr.to); tr.moved = true; if (tr.enter) g.hud.toast(pick(HE.interiors.welcome), 2600); }
      g.hud.setFade(tr.t < F ? tr.t / F : Math.max(0, 1 - (tr.t - F * 1.4) / F));
      if (tr.t > F * 2.4) { this.trans = null; g.hud.setFade(0); }
    }
    const b = this.#body();
    const L = interiorAt(this.list, b.x, b.z);
    if (L !== this.current) {
      for (const I of this.list) /** @type {any} */ (I).group.visible = I === L;
      this.current = L;
      if (L && !this.people.has(L.key)) this.#populate(L);
      for (const [key, list] of this.people) for (const s of list) s.rig.root.visible = key === L?.key;
    }
    if (L) {
      for (const s of this.people.get(L.key) ?? []) this.#step(s, L, dt);
      /** @type {any} */ (L).group.userData.tick?.(dt);
    }
  }

  /** Put the active player (on foot) at a spot and snap the camera behind them. */
  #move(to) {
    const g = this.game, p = g.crew.active, b = p.body;
    b.place(to.x, to.z, to.angle);
    b.y = g.colliders.groundHeight(to.x, to.z);
    b._good = null;
    g.cameraRig.yaw = to.angle;
    g.cameraRig.first = true;
    g.focus.x = to.x; g.focus.z = to.z;
  }

  /** Shoppers walking between points, and staff at their posts. @param {any} L */
  #populate(L) {
    const models = npcModels('pedestrians'), list = [];
    this.people.set(L.key, list);
    if (!models.length) return; // the procedural fallback crowd stays outside
    const make = (x, z, angle, level, staff) => {
      const rig = new AssetRig(models[Math.floor(Math.random() * models.length)], { accent: '#ffffff' }, { outfit: randomOutfit() });
      rig.hand.visible = false;
      this.game.renderer.scene.add(rig.root);
      const y = level ? L.gallery.y : 0;
      list.push({ rig, x, z, y, level, angle, tx: x, tz: z, speed: 0, wait: Math.random() * 3, staff });
    };
    for (const s of L.staff) make(s.x, s.z, s.angle, 0, true);
    for (let i = 0; i < L.spec.shoppers; i++) {
      const level = L.walk[1].length && i % 3 === 2 ? 1 : 0, pts = L.walk[level];
      if (!pts.length) continue;
      const p = pts[Math.floor(Math.random() * pts.length)];
      make(p.x, p.z, Math.random() * Math.PI * 2, level, false);
    }
  }

  /** @param {any} s @param {any} L @param {number} dt */
  #step(s, L, dt) {
    let want = 0;
    if (!s.staff) {
      const dx = s.tx - s.x, dz = s.tz - s.z, d = Math.hypot(dx, dz);
      if (d < CONFIG.arrive) {
        s.wait -= dt;
        if (s.look != null) s.angle = lerpAngle(s.angle, s.look, Math.min(1, dt * 4)); // face the window
        if (s.wait <= 0) {
          // Now and then stop at a shop window and look; otherwise wander to another point.
          const shops = L.browse?.[s.level] ?? [], browse = shops.length && Math.random() < DECOR.browseChance;
          const pts = browse ? shops : L.walk[s.level], p = pts[Math.floor(Math.random() * pts.length)];
          s.tx = p.x; s.tz = p.z; s.look = browse ? p.angle : null;
          const P = browse ? DECOR.browsePause : CONFIG.pause;
          s.wait = P[0] + Math.random() * (P[1] - P[0]);
          s.pace = CONFIG.shopperSpeed[0] + Math.random() * (CONFIG.shopperSpeed[1] - CONFIG.shopperSpeed[0]);
        }
      } else {
        want = s.pace ?? 1.2;
        s.angle = lerpAngle(s.angle, Math.atan2(dz, dx), Math.min(1, dt * 6));
      }
    }
    s.speed = approach(s.speed, want, dt * 3);
    if (s.speed > 0.01) {
      const r = this.game.colliders.resolveCircle(s.x + Math.cos(s.angle) * s.speed * dt, s.z + Math.sin(s.angle) * s.speed * dt, CONFIG.radius, s.y);
      if (r.hit) { s.tx = s.x; s.tz = s.z; } // bumped into something: pick a new point next time
      s.x = r.x; s.z = r.z;
    }
    s.rig.animate(dt, { mode: 'move', speed: s.speed });
    s.rig.root.position.set(s.x, s.y, s.z);
    s.rig.root.rotation.set(0, -s.angle, 0);
  }
}
