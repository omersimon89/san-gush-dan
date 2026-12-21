// @ts-check
import * as THREE from 'three';

/**
 * What weapons look like in the world: bullet tracers and muzzle flashes, rockets with smoke trails,
 * explosions, amba blobs, shakshuka cans, puddles (amba yellow, bubbling red sauce) and the Beach Speaker's sonic ring.
 * Owns only meshes; the Weapons system tells it what happened.
 */
const lam = (o) => new THREE.MeshLambertMaterial(o);
const basic = (o) => new THREE.MeshBasicMaterial(o);
const CONFIG = { trailEvery: 0.025, trailLife: 1.1, smokeMax: 160, sparkLife: 0.15 };

export class WeaponFx {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.scene = scene;
    this.m = {
      tracer: basic({ color: '#fff2a8', transparent: true, opacity: 0.9 }),
      flash: basic({ color: '#ffd166', transparent: true, opacity: 0.95 }),
      rocket: lam({ color: '#4b5320' }), warhead: lam({ color: '#2b2b2b' }), flame: basic({ color: '#ff9f1c' }),
      smoke: lam({ color: '#d8d8d8', transparent: true, opacity: 0.6, depthWrite: false }),
      boom: basic({ color: '#ff7b00', transparent: true, opacity: 0.85, depthWrite: false }),
      boomCore: basic({ color: '#fff1a8', transparent: true, opacity: 0.95, depthWrite: false }),
      amba: lam({ color: '#f2b705', emissive: '#4a3000' }),
      ambaPuddle: lam({ color: '#e8a800', transparent: true, opacity: 0.88, depthWrite: false }),
      can: lam({ color: '#c0392b' }), canTop: lam({ color: '#cfd3d6' }),
      sauce: lam({ color: '#b3261e', emissive: '#3a0805', transparent: true, opacity: 0.92, depthWrite: false }),
      bubble: lam({ color: '#e04a2f', emissive: '#4a0d05' }),
      wave: basic({ color: '#7fdbff', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
    };
    this.g = {
      unit: new THREE.BoxGeometry(1, 1, 1),
      sphere: new THREE.SphereGeometry(1, 10, 8),
      blob: new THREE.IcosahedronGeometry(0.22, 0),
      rocket: new THREE.CylinderGeometry(0.09, 0.09, 0.9, 8).rotateZ(Math.PI / 2),
      warhead: new THREE.ConeGeometry(0.16, 0.35, 8).rotateZ(-Math.PI / 2).translate(0.6, 0, 0),
      can: new THREE.CylinderGeometry(0.16, 0.16, 0.3, 10),
      disc: new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
      ring: new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2),
    };
    /** @type {{mesh:THREE.Object3D, t:number, life:number, kind:string, s?:number}[]} */
    this.fx = [];
    /** @type {Map<any, THREE.Object3D>} flying shots */
    this.shots = new Map();
    /** @type {Map<any, THREE.Group>} puddles */
    this.puddles = new Map();
    this.trailT = 0;
  }

  #add(mesh, life, kind, s) { this.scene.add(mesh); this.fx.push({ mesh, t: 0, life, kind, s }); return mesh; }

  /** A bullet: a thin streak from the muzzle to where it stopped, a flash, and a spark if it hit something. */
  tracer(a, b, life, hit) {
    const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (len > 0.2) {
      const m = new THREE.Mesh(this.g.unit, this.m.tracer);
      m.scale.set(0.04, 0.04, len);
      m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      m.lookAt(b.x, b.y, b.z);
      this.#add(m, life, 'fade');
    }
    const f = new THREE.Mesh(this.g.sphere, this.m.flash);
    f.position.set(a.x, a.y, a.z); f.scale.setScalar(0.18);
    this.#add(f, 0.05, 'fade');
    if (hit) { const s = new THREE.Mesh(this.g.sphere, this.m.flash); s.position.set(b.x, b.y, b.z); s.scale.setScalar(0.12); this.#add(s, CONFIG.sparkLife, 'pop', 0.12); }
  }

  /** @param {any} shot @param {'rocket'|'amba'|'can'} look */
  spawnShot(shot, look) {
    let o;
    if (look === 'rocket') {
      o = new THREE.Group();
      o.add(new THREE.Mesh(this.g.rocket, this.m.rocket), new THREE.Mesh(this.g.warhead, this.m.warhead));
      const fl = new THREE.Mesh(this.g.sphere, this.m.flame); fl.scale.set(0.25, 0.12, 0.12); fl.position.x = -0.55; o.add(fl);
    } else if (look === 'can') {
      o = new THREE.Group();
      o.add(new THREE.Mesh(this.g.can, this.m.can));
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.03, 10), this.m.canTop); top.position.y = 0.16; o.add(top);
    } else o = new THREE.Mesh(this.g.blob, this.m.amba);
    o.userData.look = look;
    this.scene.add(o);
    this.shots.set(shot, o);
  }

  removeShot(shot) { const o = this.shots.get(shot); if (o) { o.removeFromParent(); this.shots.delete(shot); } }

  /** Fireball + shockwave sphere + a few smoke puffs. */
  explosion(x, y, z, r) {
    const core = new THREE.Mesh(this.g.sphere, this.m.boomCore); core.position.set(x, y + 0.5, z);
    this.#add(core, 0.35, 'grow', r * 0.45);
    const ball = new THREE.Mesh(this.g.sphere, this.m.boom); ball.position.set(x, y + 0.5, z);
    this.#add(ball, 0.7, 'grow', r);
    for (let k = 0; k < 8; k++) this.#smoke(x + (Math.random() - 0.5) * r, y + 0.5 + Math.random() * 2, z + (Math.random() - 0.5) * r, 1.5 + Math.random(), 1.6);
  }

  /** The Beach Speaker: a cyan ring that races outwards. */
  wave(x, y, z, r) {
    for (const [d, life] of [[0, 0.55], [0.12, 0.7]]) {
      const m = new THREE.Mesh(this.g.ring, this.m.wave); m.position.set(x, y + 0.6 + d * 4, z);
      this.#add(m, life, 'ring', r);
    }
  }

  /** A blob of amba splatting. */
  splat(x, y, z) { const m = new THREE.Mesh(this.g.sphere, this.m.amba); m.position.set(x, y + 0.1, z); this.#add(m, 0.3, 'pop', 0.35); }

  /** @param {any} key @param {'amba'|'sauce'} kind */
  addPuddle(key, x, y, z, r, kind) {
    const g = new THREE.Group();
    g.position.set(x, y + 0.04, z);
    const d = new THREE.Mesh(this.g.disc, kind === 'amba' ? this.m.ambaPuddle : this.m.sauce);
    d.scale.set(r, 1, r * (0.75 + Math.random() * 0.25)); d.rotation.y = Math.random() * 3;
    d.renderOrder = 1;
    g.add(d);
    if (kind === 'sauce') for (let k = 0; k < 6; k++) {
      const b = new THREE.Mesh(this.g.sphere, this.m.bubble);
      const a = Math.random() * 6.28, rr = Math.random() * r * 0.7;
      b.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr); b.scale.setScalar(0.01);
      b.userData.phase = Math.random() * 3;
      g.add(b);
    }
    g.userData.kind = kind;
    this.scene.add(g);
    this.puddles.set(key, g);
  }

  removePuddle(key) { const g = this.puddles.get(key); if (g) { g.removeFromParent(); this.puddles.delete(key); } }

  #smoke(x, y, z, s, life) {
    if (this.fx.length > CONFIG.smokeMax) return;
    const m = new THREE.Mesh(this.g.sphere, this.m.smoke); m.position.set(x, y, z);
    this.#add(m, life, 'smoke', s);
  }

  /** @param {number} dt */
  update(dt) {
    this.trailT -= dt;
    const trail = this.trailT <= 0;
    if (trail) this.trailT = CONFIG.trailEvery;
    for (const [shot, o] of this.shots) {
      o.position.set(shot.x, shot.y, shot.z);
      const h = Math.hypot(shot.vx, shot.vz);
      o.rotation.set(0, -Math.atan2(shot.vz, shot.vx), Math.atan2(shot.vy, h));
      if (o.userData.look === 'can') { o.rotation.x += shot.age * 9; }
      if (trail && o.userData.look === 'rocket') this.#smoke(shot.x, shot.y, shot.z, 0.35, CONFIG.trailLife);
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      const u = Math.min(1, f.t / f.life), m = /** @type {THREE.Mesh} */ (f.mesh);
      if (f.kind === 'grow') m.scale.setScalar(f.s * (0.3 + 0.7 * Math.sqrt(u)));
      else if (f.kind === 'ring') m.scale.setScalar(Math.max(0.1, f.s * u));
      else if (f.kind === 'pop') m.scale.setScalar(f.s * (1 - u * 0.6));
      else if (f.kind === 'smoke') { m.scale.setScalar(f.s * (0.5 + u)); m.position.y += dt * 1.2; }
      if (f.t >= f.life) { m.removeFromParent(); this.fx.splice(i, 1); }
    }
    for (const g of this.puddles.values()) {
      if (g.userData.kind !== 'sauce') continue;
      for (const b of g.children.slice(1)) {
        b.userData.phase += dt * 1.7;
        const p = b.userData.phase % 1;
        b.scale.setScalar(0.05 + p * 0.22);
      }
    }
  }
}
