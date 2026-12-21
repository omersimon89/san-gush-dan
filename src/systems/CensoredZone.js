// @ts-check
import { ZoneState, AcidRain, applyZoneVisibility } from '../world/censoredZone.js';
import { buildTheropod, buildLongneck, buildAlien, buildUfo, animateDino, animateAlien, animateUfo } from '../render/models/anomalyModels.js';
import { damp, lerpAngle } from '../core/math.js';
import { HE } from '../ui/strings.he.js';

/**
 * Petah Tikva, the Censored Zone, at run time. Outside it's an ordinary city; crossing the boundary
 * (world/censoredZone.js) reveals the hidden layer (world/censoredModels.js) with a glitch, and leaving hides it again.
 * Inside: dinosaurs roam the two streets (raptors chase people on foot, the T-Rex stomps at anything, the
 * long-neck just grazes), aliens stroll the sidewalks and wave, UFOs hover, the volcanoes smoke and erupt, and the
 * lava burns feet. Nothing here moves while you're outside. Weapons knock dinosaurs and aliens over (weaponHits.js).
 * Emits 'censored:enter' / 'censored:leave' / 'censored:erupt'.
 */
const CONFIG = {
  dino: {
    trex: { scale: 1, r: 1.6, h: 4.5, walk: 2.2, chase: 5.5, notice: 18, hit: 22, carDmg: 10, push: 11, stun: 2, color: '#5f7d3a', belly: '#c9b77a' },
    raptor: { scale: 0.42, r: 0.55, h: 1.7, walk: 2.6, chase: 7.4, notice: 14, hit: 9, carDmg: 3, push: 6, stun: 4, color: '#8a6d3b', belly: '#d8c08c', stripe: '#3b2a14', crest: true },
    longneck: { r: 1.8, h: 9, walk: 1.1, chase: 0, notice: 0, hit: 0, carDmg: 2, push: 5, stun: 3 },
  },
  chaseTime: 6, restTime: 4, hitCooldown: 1.6, carHitSpeed: 4,
  alienWalk: 1.1, alienWave: 5, alienDown: 3,
  lavaDamage: 6, lavaTick: 0.5,
  eruptEvery: [6, 11], eruptTime: 2.2, emberGravity: 9,
  toastEvery: 25,
};

export class CensoredZone {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.P = game.layout.petahTikva;
    this.view = game.world?.censored ?? null;
    this.state = this.P ? new ZoneState(this.P.rect) : null;
    this.lavaCd = 0; this.toastCd = 0; this.roared = false; this.acidToast = false;
    this.acid = new AcidRain();
    this.dinos = []; this.aliens = []; this.ufos = [];
    if (!this.P || !this.view) return;
    const parent = this.view.hidden;
    for (const d of this.P.dinos) {
      const spec = CONFIG.dino[d.kind];
      const rig = d.kind === 'longneck' ? buildLongneck() : buildTheropod(spec);
      parent.add(rig.root);
      this.dinos.push({ kind: d.kind, spec, rig, home: d, x: d.x, z: d.z, y: 0, angle: Math.random() * 6.28, speed: 0, phase: 0, mode: 'wander', t: 0, hitCd: 0, target: null });
    }
    const lines = this.P.alienLines;
    for (let i = 0; i < this.P.aliens && lines.length; i++) {
      const ln = lines[i % lines.length], rig = buildAlien();
      parent.add(rig.root);
      const x = ln.x0 + ((i * 0.37 + 0.2) % 1) * (ln.x1 - ln.x0);
      this.aliens.push({ line: ln, rig, x, z: ln.z, y: 0, dir: i % 2 ? 1 : -1, phase: i, t: 0, down: 0, wave: false });
    }
    for (const u of this.P.ufos) {
      const rig = buildUfo(!!u.beam);
      parent.add(rig.root);
      this.ufos.push({ ...u, rig, a: Math.random() * 6.28, x: u.x, z: u.z });
    }
    applyZoneVisibility(this.view, 0);
  }

  get inside() { return !!this.state?.inside; }
  get reveal() { return this.state?.reveal ?? 0; }

  /** @param {number} dt */
  update(dt) {
    if (!this.state) return;
    const g = this.game, p = g.crew.active, v = p.vehicle, b = v ? v.body : p.body;
    const height = v?.plane ? b.y - g.colliders.groundHeight(b.x, b.z) : 0;
    const ev = this.state.update(dt, { x: b.x, z: b.z, height, indoor: !!g.interiors?.inside });
    this.toastCd -= dt;
    if (ev === 'enter') { g.hud.toast(HE.toasts2.censoredEnter, 5000); g.hud.glitch?.(); g.bus.emit('censored:enter', {}); this.roared = false; this.acidToast = false; }
    if (ev === 'leave') { g.hud.toast(HE.toasts2.censoredLeave, 4000); g.hud.glitch?.(); g.bus.emit('censored:leave', {}); }
    // Acid rain: a light burn every few seconds unless you're in a vehicle (or indoors, which is outside the zone).
    const burn = this.acid.update(dt, this.state.inside && this.state.reveal >= 1, !v && !p.down);
    if (burn) {
      p.damage(burn, g.bus);
      g.hud.acidSplash?.();
      g.bus.emit('censored:acid', { n: burn });
      if (!this.acidToast) { this.acidToast = true; g.hud.toast(HE.toasts2.acidRain, 4000); }
    }
    if (this.state.reveal <= 0) return;
    for (const d of this.dinos) this.#dino(d, dt, p, v, b);
    for (const a of this.aliens) this.#alien(a, dt, b);
    for (const u of this.ufos) u.a += dt * 0.25;
    this.#lava(dt, p, v);
  }

  #dino(d, dt, p, v, b) {
    const g = this.game, S = d.spec, R = this.P.rect;
    d.t -= dt; d.hitCd -= dt;
    const near = Math.hypot(b.x - d.x, b.z - d.z), onFoot = !v && !p.down;
    let want = S.walk, dir = d.angle;
    if (d.mode === 'stun') { want = 0; if (d.t <= 0) { d.mode = 'wander'; d.t = CONFIG.restTime; } }
    else if (d.mode === 'chase') {
      want = S.chase; dir = Math.atan2(b.z - d.z, b.x - d.x);
      if (d.t <= 0 || near > S.notice * 1.6 || (d.kind === 'raptor' && !onFoot)) { d.mode = 'wander'; d.t = CONFIG.restTime; }
    } else {
      if (!d.target || Math.hypot(d.target.x - d.x, d.target.z - d.z) < 2) d.target = this.#roamPoint();
      dir = Math.atan2(d.target.z - d.z, d.target.x - d.x);
      const prey = d.kind === 'raptor' ? onFoot : !p.down;
      if (S.chase && prey && near < S.notice && d.t <= 0) {
        d.mode = 'chase'; d.t = CONFIG.chaseTime;
        if (d.kind === 'trex' && !this.roared) { this.roared = true; g.hud.toast(HE.toasts2.trexRoar, 3500); }
        g.bus.emit('censored:roar', { x: d.x, z: d.z, kind: d.kind });
      }
    }
    // Contact: knock a person flying, shove (and dent) a car.
    const reach = S.r + (v ? v.spec.length * 0.4 : 0.45);
    if (near < reach && d.hitCd <= 0 && d.mode !== 'stun') {
      d.hitCd = CONFIG.hitCooldown;
      const nx = (b.x - d.x) / (near || 1), nz = (b.z - d.z) / (near || 1);
      if (v) {
        if (!v.plane) { v.body.vx += nx * S.push; v.body.vz += nz * S.push; v.body.health = Math.max(0, v.body.health - S.carDmg); }
        if (Math.abs(v.body.forwardSpeed ?? 0) > CONFIG.carHitSpeed) { d.mode = 'stun'; d.t = S.stun; }
      } else if (!p.down) {
        if (S.hit) p.damage(S.hit, g.bus);
        p.body.vx += nx * S.push; p.body.vz += nz * S.push; p.body.vy = 5; p.body.grounded = false;
        p.body.x += nx * 0.6; p.body.z += nz * 0.6; // the step after resolves any wall
        if (this.toastCd <= 0) { this.toastCd = CONFIG.toastEvery; g.hud.toast(HE.toasts2[d.kind === 'raptor' ? 'raptorHit' : 'dinoHit'], 2500); }
      }
      if (d.mode === 'chase') { d.mode = 'wander'; d.t = CONFIG.restTime; }
    }
    d.angle = lerpAngle(d.angle, dir, damp(d.kind === 'longneck' ? 1.2 : 4, dt));
    d.speed += (want - d.speed) * damp(3, dt);
    let nx = d.x + Math.cos(d.angle) * d.speed * dt, nz = d.z + Math.sin(d.angle) * d.speed * dt;
    // They never leave the zone (so nobody outside ever sees one).
    const m = S.r + 2;
    nx = Math.min(R.maxX - m, Math.max(R.minX + m, nx)); nz = Math.min(R.maxZ - m, Math.max(R.minZ + m, nz));
    const r = g.colliders.resolveCircle(nx, nz, S.r, 0);
    if (Math.hypot(r.x - nx, r.z - nz) > 0.01 && d.mode === 'wander') d.target = this.#roamPoint();
    d.x = r.x; d.z = r.z;
    d.y = g.colliders.groundHeight(d.x, d.z);
    d.phase += d.speed * dt * (d.kind === 'raptor' ? 5 : d.kind === 'trex' ? 1.4 : 1.6);
    if (d.rig.roar > 0 || d.mode === 'chase') d.rig.roar = Math.max(0, Math.min(1, d.rig.roar + (d.mode === 'chase' ? dt * 3 : -dt * 2)));
  }

  #roamPoint() {
    const list = this.P.roam, r = list[Math.floor(Math.random() * list.length)];
    return { x: r.minX + Math.random() * (r.maxX - r.minX), z: r.minZ + Math.random() * (r.maxZ - r.minZ) };
  }

  #alien(a, dt, b) {
    const L = a.line;
    if (a.down > 0) { a.down -= dt; return; }
    const near = Math.hypot(b.x - a.x, b.z - a.z);
    a.wave = near < CONFIG.alienWave;
    const sp = a.wave ? 0 : CONFIG.alienWalk;
    a.x += a.dir * sp * dt;
    if (a.x > L.x1) { a.x = L.x1; a.dir = -1; } else if (a.x < L.x0) { a.x = L.x0; a.dir = 1; }
    a.y = this.game.colliders.groundHeight(a.x, a.z);
    a.phase += sp * dt * 6;
    a.speed = sp;
  }

  /** Standing in lava on foot burns (a tick every half second). */
  #lava(dt, p, v) {
    this.lavaCd -= dt;
    if (v || p.down || !p.body.grounded) return;
    const b = p.body, hot = this.P.lava.some((r) => b.x >= r.minX && b.x <= r.maxX && b.z >= r.minZ && b.z <= r.maxZ);
    if (!hot || this.lavaCd > 0) return;
    this.lavaCd = CONFIG.lavaTick;
    p.damage(CONFIG.lavaDamage, this.game.bus);
    if (this.toastCd <= 0) { this.toastCd = CONFIG.toastEvery; this.game.hud.toast(HE.toasts2.lavaBurn, 2500); }
  }

  /** Dinosaurs and aliens for AI drivers to brake for (only while they're out). @param {any[]} out */
  obstacles(out) {
    if (!this.inside) return;
    for (const d of this.dinos) out.push({ x: d.x, z: d.z });
    for (const a of this.aliens) out.push({ x: a.x, z: a.z });
  }

  /** Weapon targets (weaponHits.js). */
  targets() {
    if (!this.inside) return [];
    return [
      ...this.dinos.filter((d) => d.mode !== 'stun').map((d) => ({ kind: 'creature', obj: d, x: d.x, y: d.y, z: d.z, r: d.spec.r, h: d.spec.h })),
      ...this.aliens.filter((a) => a.down <= 0).map((a) => ({ kind: 'creature', obj: a, x: a.x, y: a.y, z: a.z, r: 0.35, h: 1.3 })),
    ];
  }

  /** A weapon hit a dinosaur (stunned, shoved a bit) or an alien (knocked flat). */
  hit(obj, push) {
    if (obj.line) { obj.down = CONFIG.alienDown; return; }
    obj.mode = 'stun'; obj.t = obj.spec.stun;
    const a = obj.angle + Math.PI;
    obj.x += Math.cos(a) * Math.min(2, push * 0.1); obj.z += Math.sin(a) * Math.min(2, push * 0.1);
  }

  /** Copy to the models (once per render). @param {number} dt */
  sync(dt) {
    if (!this.state || !this.view) return;
    const reveal = this.state.reveal, t = this.game.time;
    applyZoneVisibility(this.view, reveal);
    if (reveal <= 0) return;
    const e = this.state.ease;
    for (const d of this.dinos) {
      d.rig.root.position.set(d.x, d.y, d.z);
      d.rig.root.rotation.y = -d.angle;
      animateDino(d.rig, d.phase, Math.min(1, d.speed / Math.max(1, d.spec.walk)), d.mode === 'stun', t);
    }
    for (const a of this.aliens) {
      a.rig.root.position.set(a.x, a.y + (a.down > 0 ? 0.15 : 0), a.z);
      a.rig.root.rotation.y = a.wave ? -Math.atan2(this.game.crew.active.body.z - a.z, this.game.crew.active.body.x - a.x) : (a.dir > 0 ? 0 : Math.PI);
      animateAlien(a.rig, a.phase, a.speed ? 1 : 0, a.wave, a.down > 0, t);
    }
    for (const u of this.ufos) {
      const y = u.y + Math.sin(t * 1.1 + u.orbit) * 0.8 + (1 - e) * 30;
      u.rig.root.position.set(u.x + Math.cos(u.a) * u.orbit, y, u.z + Math.sin(u.a) * u.orbit * 0.6);
      animateUfo(u.rig, t, y);
    }
    this.view.lavaTex.offset.set(t * 0.05, t * 0.12);
    for (const vo of this.view.volcanoes) this.#volcano(vo, dt, t);
  }

  /** Smoke puffs drift up; embers fountain out, a lot more during an eruption. */
  #volcano(vo, dt, t) {
    const h = vo.v.h;
    vo.next -= dt;
    if (vo.next <= 0) {
      vo.burst = CONFIG.eruptTime;
      vo.next = CONFIG.eruptEvery[0] + Math.random() * (CONFIG.eruptEvery[1] - CONFIG.eruptEvery[0]);
      if (this.inside) this.game.bus.emit('censored:erupt', { x: vo.v.x, z: vo.v.z });
    }
    vo.burst = Math.max(0, vo.burst - dt);
    const hot = vo.burst > 0 ? 1 : 0;
    vo.crater.color.setRGB(1, 0.55 + 0.25 * Math.sin(t * 6) + 0.2 * hot, 0.08);
    for (const s of vo.smoke) {
      s.t = (s.t + dt * (0.12 + 0.12 * hot)) % 1;
      const k = s.t, size = 1 + k * 4;
      s.m.position.set(s.dx * k * 5, h + k * 18, s.dz * k * 5);
      s.m.scale.setScalar(size);
      /** @type {any} */ (s.m.material).opacity = 0.55 * (1 - k);
    }
    const pos = vo.pos, vel = vo.vel, n = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      if (pos[j + 1] <= 0.5 || (pos[j] === 0 && pos[j + 1] === 0)) {
        if (!hot && Math.random() > 0.08) { pos[j + 1] = -50; continue; } // idle: only a trickle
        const a = Math.random() * 6.28, sp = (hot ? 5 : 2) + Math.random() * 4;
        pos[j] = Math.cos(a) * 0.6; pos[j + 1] = h; pos[j + 2] = Math.sin(a) * 0.6;
        vel[j] = Math.cos(a) * sp * 0.5; vel[j + 1] = (hot ? 12 : 6) + Math.random() * 6; vel[j + 2] = Math.sin(a) * sp * 0.5;
      }
      vel[j + 1] -= CONFIG.emberGravity * dt;
      pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
    }
    vo.embers.geometry.attributes.position.needsUpdate = true;
  }
}
