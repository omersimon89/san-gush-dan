// @ts-check
import { WEAPONS, WEAPON_FX } from '../data/weapons.js';
import { Arsenal } from './Arsenal.js';
import { aimAssist, bulletEnd, Flyer } from '../physics/Shot.js';
import { collectTargets, applyHit, blast } from './weaponHits.js';
import { WeaponFx } from '../render/WeaponFx.js';
import { HE, fill } from '../ui/strings.he.js';

/**
 * The crew's weapons: switching (Q / 1–8), firing on foot (left click, or F when there's nothing to interact with),
 * bullets, rockets, amba blobs, shakshuka cans, the Beach Speaker, melee swings, and the puddles they leave.
 * Emits 'weapon:fire' { id, x, z } and 'weapon:boom' { x, z } (sound, police) plus 'combat:hit' via weaponHits.
 */
const CONFIG = { muzzleUp: 1.35, muzzleFwd: 0.55, aimPose: 0.7, toastCd: 2.5, flyerLife: 6, restPitch: 0.3, pitchGain: 1.2, crosshairDist: 30 };
const SLOTS = /** @type {const} */ (['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8']);

export class Weapons {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.arsenal = new Arsenal();
    this.fx = new WeaponFx(game.renderer.scene);
    /** @type {{f: Flyer, spec: any, owner: any}[]} */
    this.flyers = [];
    /** @type {{x:number, y:number, z:number, r:number, t:number, kind:'amba'|'sauce', spec:any}[]} */
    this.puddles = [];
    this.toastCd = 0;
    this.fHeld = false;
    this.burn = 0;
    for (const id of WEAPONS.order) WEAPONS[id].id = id;
    game.weaponsCfg = WEAPON_FX;
  }

  /** Player input for this step (on foot only). F fires only when it found nothing to interact with. */
  update(dt, control, fPressedFree) {
    const g = this.game, I = g.input, A = this.arsenal, p = g.crew.active;
    A.update(dt);
    for (const pl of g.crew.players) pl.holdWeapon?.(pl === p && !pl.vehicle && A.current !== 'fists' ? A.current : null);
    if ((I.isDown('fire') || I.isDown('aim')) && !p.vehicle) p.aimT = Math.max(p.aimT, 0.25);
    p.aimPitch = this.aim(p).dir.y;
    this.toastCd -= dt;
    if (control) {
      if (I.wasPressed('nextWeapon')) this.#switched(A.cycle(I.mode === 'keys' && I.isDown('sprint') ? -1 : 1));
      if (I.wasPressed('prevWeapon')) this.#switched(A.cycle(-1));
      SLOTS.forEach((k, i) => { if (I.wasPressed(k)) { const id = A.select(i); if (id) this.#switched(id); } });
      if (fPressedFree) this.fHeld = true;
      if (!I.isDown('interact')) this.fHeld = false;
      const auto = A.spec.auto;
      const trigger = I.wasPressed('fire') || fPressedFree || (auto && (I.isDown('fire') || this.fHeld));
      if (trigger) this.#tryFire(p);
      if (I.wasPressed('altFire')) this.#altFire(p);
    }
    this.#flyers(dt);
    this.#puddles(dt);
  }

  #switched(id) { this.game.bus.emit('weapon:switch', { id }); }

  #say(text) { if (this.toastCd <= 0) { this.toastCd = CONFIG.toastCd; this.game.hud.toast(text, 2200); } }

  /**
   * Where you aim: the camera's heading, tilted by how far the mouse moved the camera from its resting pitch
   * (resting = straight ahead). Returns the muzzle and a unit direction. The crosshair is drawn where this ray lands.
   */
  aim(p) {
    const g = this.game, yaw = g.cameraRig.yaw, b = p.body;
    const tilt = Math.max(-0.5, Math.min(0.6, (CONFIG.restPitch - g.cameraRig.pitch) * CONFIG.pitchGain));
    const c = Math.cos(tilt);
    const dir = { x: Math.cos(yaw) * c, y: Math.sin(tilt), z: Math.sin(yaw) * c };
    const m = { x: b.x + Math.cos(yaw) * CONFIG.muzzleFwd, y: b.y + CONFIG.muzzleUp, z: b.z + Math.sin(yaw) * CONFIG.muzzleFwd };
    return { m, dir };
  }

  /** The point the crosshair should sit on (world space). */
  aimPoint() {
    const p = this.game.crew.active, { m, dir } = this.aim(p);
    const end = bulletEnd(this.game.colliders, m, dir, CONFIG.crosshairDist);
    return end;
  }
  #tryFire(p) {
    const g = this.game, A = this.arsenal;
    if (p.vehicle) { this.#say(HE.toasts2.noFireInCar); return; }
    const r = A.ready();
    if (r === 'empty') { this.#say(fill(HE.toasts2.noAmmo, { weapon: HE.weapons[A.current] })); return; }
    if (r !== 'ok' || !A.fire()) return;
    const spec = A.spec, { m, dir } = this.aim(p);
    p.body.angle = Math.atan2(dir.z, dir.x);
    p.aimT = CONFIG.aimPose;
    if (spec.kind === 'melee') p.startThrow?.();
    g.bus.emit('weapon:fire', { id: spec.id, x: m.x, z: m.z });
    if (spec.loud) { g.pedestrians.panic(m.x, m.z, 25); g.wanted.crime(spec.explosive ? 'explosion' : 'gunfire', g.police.witnessed?.() ?? this.#witnessed(m)); }
    switch (spec.kind) {
      case 'melee': return this.#melee(p, spec);
      case 'hitscan': return this.#bullet(p, spec, m, dir);
      case 'rocket': return this.#launch(p, spec, m, dir, 0, 'rocket');
      case 'blob': return this.#launch(p, spec, m, dir, spec.lift, 'amba');
      case 'lob': return this.#launch(p, spec, m, dir, spec.lift, 'can');
      case 'wave': return this.#wave(p, spec);
      default: return undefined;
    }
  }

  /** Someone saw it: a pedestrian, a cop or a drone close by. */
  #witnessed(at) {
    const g = this.game, near = (x, z, r) => Math.hypot(x - at.x, z - at.z) < r;
    return g.pedestrians.peds.some((q) => q.mode !== 'down' && near(q.x, q.z, 35)) || g.police.officers.length > 0 || g.police.units.length > 0;
  }

  /** Right click / V: the chair is thrown (from the crew's stash, like Hezi's rage chairs). */
  #altFire(p) {
    const g = this.game;
    if (p.vehicle || this.arsenal.current !== 'chair') return;
    if (g.crew.chairs <= 0) { this.#say(HE.toasts.noChairs); return; }
    g.crew.chairs--;
    g.combat.throwChair(p, g.cameraRig.yaw);
  }

  #melee(p, spec) {
    const g = this.game, b = p.body, fx = Math.cos(b.angle), fz = Math.sin(b.angle);
    for (const t of collectTargets(g, p)) {
      const dx = t.x - b.x, dz = t.z - b.z, d = Math.hypot(dx, dz);
      if (!(d < spec.range + t.r) || t.y > b.y + 2.2 || t.y + t.h < b.y) continue;
      const cos = d > 1e-3 ? (dx * fx + dz * fz) / d : 1;
      if (Math.acos(Math.max(-1, Math.min(1, cos))) > spec.arc / 2) continue;
      applyHit(g, t, spec, { x: d > 1e-3 ? dx / d : fx, z: d > 1e-3 ? dz / d : fz }, p);
    }
  }

  #bullet(p, spec, m, dir0) {
    const g = this.game, s = spec.spread;
    const dir = { x: dir0.x + (Math.random() - 0.5) * s, y: dir0.y + (Math.random() - 0.5) * s * 0.5, z: dir0.z + (Math.random() - 0.5) * s };
    const n = Math.hypot(dir.x, dir.y, dir.z); dir.x /= n; dir.y /= n; dir.z /= n;
    const wall = bulletEnd(g.colliders, m, dir, spec.range);
    const visible = (t) => g.colliders.segmentClearFraction(m.x, m.y, m.z, t.x, t.y + t.h * 0.6, t.z) > 0.97;
    const hit = aimAssist(m, dir, collectTargets(g, p), WEAPONS.assist, Math.hypot(wall.x - m.x, wall.z - m.z) + 1, visible);
    if (hit) {
      const t = hit.t, hy = Math.min(t.y + t.h * 0.6, Math.max(t.y + 0.2, m.y + dir.y * hit.d));
      this.fx.tracer(m, { x: t.x, y: hy, z: t.z }, WEAPON_FX.tracerTime, true);
      const hd = Math.hypot(dir.x, dir.z) || 1;
      applyHit(g, t, spec, { x: dir.x / hd, z: dir.z / hd }, p);
    } else this.fx.tracer(m, wall, WEAPON_FX.tracerTime, wall.wall);
  }

  #launch(p, spec, m, dir, lift, look) {
    const g = this.game, sp = spec.speed;
    const f = new Flyer(m.x, m.y, m.z, dir.x * sp, dir.y * sp + lift, dir.z * sp, spec.gravity ?? 0, look === 'rocket' ? spec.range / sp : CONFIG.flyerLife);
    this.flyers.push({ f, spec, owner: p });
    this.fx.spawnShot(f, look);
    if (this.flyers.length > WEAPON_FX.maxProjectiles) this.#drop(0);
    g.bus.emit('weapon:launch', { id: spec.id });
  }

  #wave(p, spec) {
    const g = this.game, b = p.body;
    this.fx.wave(b.x, b.y, b.z, spec.radius);
    blast(g, b.x, b.y + 0.8, b.z, spec.radius, spec, p);
  }

  #flyers(dt) {
    if (!this.flyers.length) return;
    const g = this.game, targets = collectTargets(g, g.crew.active);
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const { f, spec, owner } = this.flyers[i];
      f.step(dt, g.colliders);
      let hitT = null;
      if (f.alive) {
        for (const t of targets) {
          if (t.kind === 'vehicle' && t.obj === owner.vehicle) continue;
          if (Math.hypot(t.x - f.x, t.z - f.z) < t.r + 0.35 && f.y > t.y - 0.2 && f.y < t.y + t.h + 0.3) { hitT = t; f.hitTarget(); break; }
        }
      }
      if (f.alive) continue;
      this.#impact(f, spec, owner, hitT);
      this.#drop(i);
    }
  }

  #impact(f, spec, owner, t) {
    const g = this.game;
    if (spec.kind === 'blob') {
      if (t) applyHit(g, t, spec, { x: Math.sign(f.vx) || 1, z: 0 }, owner);
      this.fx.splat(f.x, f.y, f.z);
      if (!t && f.stop === 'ground') this.#addPuddle(f.x, f.y, f.z, 'amba', spec);
      return;
    }
    if (spec.explosive) {
      this.fx.explosion(f.x, f.y, f.z, spec.radius);
      blast(g, f.x, f.y, f.z, spec.radius, spec, owner);
      g.bus.emit('weapon:boom', { x: f.x, z: f.z, big: spec.id === 'rpg' });
      if (spec.puddle) this.#addPuddle(f.x, g.colliders.groundHeight(f.x, f.z), f.z, 'sauce', spec);
    }
  }

  #addPuddle(x, y, z, kind, spec) {
    const P = spec.puddle, pd = { x, y, z, r: P.r, t: P.time, kind, spec: P };
    this.puddles.push(pd);
    this.fx.addPuddle(pd, x, y, z, P.r, kind);
    if (this.puddles.length > WEAPON_FX.maxPuddles) { const [old] = this.puddles.splice(0, 1); this.fx.removePuddle(old); }
  }

  /** Puddles: amba makes tires slip and feet slow; red sauce bubbles and burns whoever stands in it. */
  #puddles(dt) {
    const g = this.game;
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      const pd = this.puddles[i];
      pd.t -= dt;
      if (pd.t <= 0) { this.puddles.splice(i, 1); this.fx.removePuddle(pd); continue; }
      const inside = (x, z, r = 0) => Math.hypot(x - pd.x, z - pd.z) < pd.r + r;
      for (const v of g.vehicles) if (inside(v.body.x, v.body.z, 0.8)) v.body.slickT = Math.max(v.body.slickT ?? 0, pd.spec.slick ?? 0.6);
      for (const pl of g.crew.players) {
        if (pl.vehicle || pl.down || !inside(pl.body.x, pl.body.z)) continue;
        pl.body.slowT = Math.max(pl.body.slowT ?? 0, pd.spec.slow ?? 0);
        if (pd.spec.burn && pl === g.crew.active) {
          this.burn += pd.spec.burn * dt;
          if (this.burn >= 3) { pl.damage(Math.floor(this.burn), g.bus); this.burn -= Math.floor(this.burn); }
        }
      }
    }
  }

  #drop(i) { const [x] = this.flyers.splice(i, 1); this.fx.removeShot(x.f); }

  /** A weapons pickup (the white chair icon) refills ammo. */
  restock() { const got = this.arsenal.restock(); if (got.length) this.game.hud.toast(HE.toasts2.ammo, 2000); return got; }

  /** @param {number} dt */
  sync(dt) { this.fx.update(dt); }
}
