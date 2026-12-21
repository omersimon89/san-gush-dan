// @ts-check
import * as THREE from 'three';
import { Crowd } from '../../render/Crowd.js';
import { SpeechBubble } from '../../render/SpeechBubble.js';
import { bake } from '../../render/models/carModels.js';
import { Vehicle } from '../../entities/Vehicle.js';
import { crossingsOf } from '../../world/layout/streets.js';
import { clamp } from '../../core/math.js';
import { EVENTS } from '../../data/events.js';
import { VEHICLES } from '../../data/vehicles.js';
import { PEDESTRIANS } from '../../data/police.js';
import { CYCLISTS, nearestBike, takeBike, stepFleeing, stepStopped } from './cyclists.js';
import { HE, pick } from '../../ui/strings.he.js';

/**
 * Yom Kippur Mode: every car vanishes and kids on bicycles take over the roads, highways included.
 * Driving a car fills the neighborhood's disapproval: first things get thrown at you, then the kids block the street.
 * Some kids stop to chat, their bike on its stand. Any bike can be taken with F (a rider's, a parked one, a fallen one):
 * the kid lets go and runs off yelling, and you ride away on a real bicycle (VEHICLES.bicycle).
 */
const BIKE_COLORS = ['#e63946', '#1d70b8', '#2a9d8f', '#ffb703', '#ff99c8', '#8ac926'];
const SEAT_Y = 0.92, HIP = 0.87, LEAN = 0.22;

export class YomKippur {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.key = 'yomKippur';
    this.meter = 0;
    /** @type {any[]} */
    this.riders = [];
    this.built = false;
    this.cross = new Map(game.layout.roads.map((r) => [r, crossingsOf(r, game.layout.roads)]));
  }

  #build() {
    const C = EVENTS.yomKippur, scene = this.game.renderer.scene, n = C.cyclists;
    this.crowd = new Crowd(scene, n);
    const frame = bake([
      { w: 0.62, h: 0.05, d: 0.05, x: 0.08, y: 0.78, z: 0, c: '#ffffff', rz: -0.05 },   // top tube
      { w: 0.7, h: 0.055, d: 0.055, x: 0.14, y: 0.56, z: 0, c: '#ffffff', rz: 0.72 },   // down tube
      { w: 0.05, h: 0.55, d: 0.05, x: -0.18, y: 0.6, z: 0, c: '#ffffff', rz: -0.25 },   // seat tube
      { w: 0.5, h: 0.035, d: 0.09, x: -0.32, y: 0.34, z: 0, c: '#ffffff' },             // chain stays
      { w: 0.5, h: 0.035, d: 0.09, x: -0.3, y: 0.58, z: 0, c: '#ffffff', rz: 0.85 },    // seat stays
      { w: 0.05, h: 0.6, d: 0.08, x: 0.4, y: 0.62, z: 0, c: '#9aa0a6', rz: 0.32 },      // fork
      { w: 0.25, h: 0.06, d: 0.14, x: -0.28, y: SEAT_Y - 0.03, z: 0, c: '#222222' },    // saddle
      { w: 0.06, h: 0.06, d: 0.55, x: 0.34, y: 0.98, z: 0, c: '#222222' },              // handlebar
      { w: 0.18, h: 0.18, d: 0.03, x: 0.0, y: 0.32, z: 0.06, c: '#9aa0a6' },            // chainring
    ]);
    this.bikes = new THREE.InstancedMesh(frame, new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true }), n);
    this.wheels = new THREE.InstancedMesh(new THREE.TorusGeometry(0.3, 0.04, 5, 14), new THREE.MeshLambertMaterial({ color: '#1b1b1b' }), n * 2);
    for (const m of [this.bikes, this.wheels]) { m.frustumCulled = false; m.castShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    const P = PEDESTRIANS, r = (l) => l[Math.floor(Math.random() * l.length)];
    for (let i = 0; i < n; i++) this.crowd.setLook(i, { skin: r(P.skins), hair: r(P.hair), shirt: '#ffffff', pants: r(['#ffffff', '#1d3557', '#cfd8dc']) }); // white for the holiday
    this.bubbles = Array.from({ length: 2 }, () => new SpeechBubble(scene, 1.5));
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
    this.built = true;
  }

  start() {
    if (!this.built) this.#build();
    const g = this.game, C = EVENTS.yomKippur;
    g.traffic.suspend(true);
    this.meter = 0; this.throwCd = 0; this.blockCd = 0; this.chatCd = 2;
    this.riders = Array.from({ length: C.cyclists }, () => this.#place({}));
    this.crowd.setVisible(true); this.bikes.visible = this.wheels.visible = true;
    g.hud.toast(HE.events.yomKippur.start, 6000);
  }

  end() {
    const g = this.game;
    g.traffic.suspend(false);
    this.crowd.setVisible(false); this.bikes.visible = this.wheels.visible = false;
    for (const b of this.bubbles) b.say('', 0);
    g.hud.toast(HE.events.yomKippur.end, 5000);
  }

  /** Put a rider (with a new bike) on a random road near the player; some stop to chat. */
  #place(r) {
    const C = EVENTS.yomKippur, f = this.game.focus, roads = this.game.layout.roads;
    for (let k = 0; k < 30; k++) {
      const road = roads[Math.floor(Math.random() * roads.length)];
      const t = road.min + 4 + Math.random() * (road.max - road.min - 8);
      const off = (Math.random() * 2 - 1) * (road.width / 2 - 1.2);
      const x = road.axis === 'z' ? road.c + off : t, z = road.axis === 'z' ? t : road.c + off;
      const d = Math.hypot(x - f.x, z - f.z);
      if (k < 25 && (d < C.spawnRadius[0] || d > C.spawnRadius[1])) continue;
      const parked = Math.random() < CYCLISTS.parkedShare, [p0, p1] = CYCLISTS.parkedTime;
      return Object.assign(r, {
        road, pos: t, off, x, z, angle: road.axis === 'z' ? Math.PI / 2 : 0, dir:Math.random() < 0.5 ? 1 : -1, speed: C.cyclistSpeed[0] + Math.random() * (C.cyclistSpeed[1] - C.cyclistSpeed[0]),
        phase: Math.random() * 6, scale: 0.72 + Math.random() * 0.2, bike: true, color: BIKE_COLORS[Math.floor(Math.random() * BIKE_COLORS.length)],
        state: parked ? 'parked' : 'ride', t: parked ? p0 + Math.random() * (p1 - p0) : 0, fresh: true,
      });
    }
    return r;
  }

  /** Riders as obstacles for AI drivers. @param {{x:number, z:number}[]} out */
  obstacles(out) { for (const r of this.riders) out.push({ x: r.x, z: r.z }); }

  /** A bike within reach (for the HUD prompt). @param {any} p */
  bikeNear(p) { return nearestBike(this.riders, p.body.x, p.body.z) >= 0; }

  /**
   * F on foot next to a bike: take it. The kid runs off yelling; you're on a bicycle (a minor crime, like a carjack).
   * @param {any} p the active player @returns {boolean} whether a bike was taken
   */
  stealBike(p) {
    const g = this.game, i = nearestBike(this.riders, p.body.x, p.body.z);
    if (i < 0) return false;
    const r = this.riders[i], bike = takeBike(r, p.body.x, p.body.z);
    const v = new Vehicle(VEHICLES.bicycle, { x: bike.x, z: bike.z, angle: bike.angle, color: bike.color }, g.renderer.scene);
    v.body.y = g.colliders.groundHeight(bike.x, bike.z);
    v.role = 'crew';
    g.vehicles.push(v);
    g.crew.getOn(p, v);
    g.wanted.crime('carjack', true);
    g.pedestrians.panic(bike.x, bike.z, 12);
    g.bus.emit('bike:stolen', { x: bike.x, z: bike.z, riding: bike.wasRiding });
    const b = this.bubbles[0];
    b.anchor = r;
    b.say(pick(HE.events.yomKippur.robbed), 3);
    g.hud.toast(pick(HE.events.yomKippur.stole));
    this.dirty = true;
    return true;
  }

  /** @param {number} dt */
  update(dt) {
    const g = this.game, C = EVENTS.yomKippur, f = g.focus, p = g.crew.active, v = p.vehicle;
    for (const r of this.riders) {
      if (r.state === 'flee') { if (stepFleeing(r, dt)) this.#place(r); continue; }
      if ((r.state === 'down' || r.state === 'parked') && !stepStopped(r, dt)) continue;
      this.#ride(r, dt);
      if (Math.hypot(r.x - f.x, r.z - f.z) > C.recycleFar) this.#place(r);
      // A car hits a kid on a bike.
      if (v && !v.spec.riderVisible && Math.abs(v.body.forwardSpeed) > 3 && Math.hypot(r.x - v.body.x, r.z - v.body.z) < 1.8) {
        Object.assign(r, { state: 'down', t: CYCLISTS.downTime });
        this.meter = Math.min(C.max, this.meter + 25);
        g.bus.emit('ped:hit', { by: 'vehicle', vehicle: v, x: r.x, z: r.z });
      }
    }
    // Disapproval: driving a car (bikes and kayaks are fine).
    const car = v && !['ebike', 'kayak', 'bicycle'].includes(v.spec.id) && Math.abs(v.body.forwardSpeed) > C.minSpeed;
    this.meter = clamp(this.meter + (car ? C.rate : -C.decay) * dt, 0, C.max);
    if (car && this.meter > C.max * 0.15 && this.meter - C.rate * dt <= C.max * 0.15) g.hud.toast(HE.events.yomKippur.warn);
    this.throwCd -= dt; this.blockCd -= dt; this.chatCd -= dt;
    if (v && this.meter >= C.throwAt && this.throwCd <= 0) {
      this.throwCd = C.throwEvery;
      v.body.health = Math.max(0, v.body.health - C.throwDamage);
      g.hud.toast(pick(HE.events.yomKippur.thrown));
    }
    if (v && this.meter >= C.blockAt && this.blockCd <= 0 && Math.abs(v.body.forwardSpeed) > 4) {
      this.blockCd = C.blockEvery;
      const a = v.body.angle, ahead = 24;
      g.roadworks.spawnLine(v.body.x + Math.cos(a) * ahead, v.body.z + Math.sin(a) * ahead, a);
      g.hud.toast(HE.events.yomKippur.blocked);
    }
    if (this.chatCd <= 0) {
      this.chatCd = 2.5 + Math.random() * 3;
      const near = this.riders.filter((r) => r.state !== 'flee' && Math.hypot(r.x - f.x, r.z - f.z) < 25);
      if (near.length) {
        const b = this.bubbles[1];
        b.anchor = near[Math.floor(Math.random() * near.length)];
        b.say(pick(HE.events.yomKippur.kids), 2);
      }
    }
  }

  /** Ride along the road (`pos` is the distance along it), turning at crossings and at the road's ends. */
  #ride(r, dt) {
    const road = r.road, prev = r.pos;
    r.pos += r.dir * r.speed * dt;
    r.phase += r.speed * dt * 2;
    if (r.pos < road.min + 3 || r.pos > road.max - 3) r.dir *= -1;
    for (const c of this.cross.get(road)) {
      if ((prev - c.at) * (r.pos - c.at) > 0 || Math.random() > 0.35) continue;
      const pos = road.c + r.off;
      r.road = c.road; r.off = clamp(r.pos - c.at, -(c.road.width / 2 - 1.2), c.road.width / 2 - 1.2); r.pos = pos; r.dir = Math.random() < 0.5 ? 1 : -1;
      break;
    }
    const R = r.road;
    r.x = R.axis === 'z' ? R.c + r.off : r.pos;
    r.z = R.axis === 'z' ? r.pos : R.c + r.off;
    r.angle = R.axis === 'z' ? (r.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (r.dir > 0 ? 0 : Math.PI);
  }

  /** Event HUD meter. */
  hudMeter() { return { label: HE.events.yomKippur.meter, value: this.meter / EVENTS.yomKippur.max }; }

  /** @param {number} progress 0..1 */
  mood(progress) {
    const s = EVENTS.yomKippur.sunsetAt;
    return { sunset: clamp((progress - s) / (1 - s), 0, 1), rain: 0 };
  }

  /** @param {number} dt */
  sync(dt) {
    if (!this.built || !this.bikes.visible) return;
    const { _m: m, _q: q, _p: pos, _s: sc } = this;
    const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(1, 0, 0), ground = this.game.colliders, zero = new THREE.Vector3(0, 0, 0), tilt = new THREE.Quaternion();
    this.riders.forEach((r, i) => {
      if (r.fresh) { this.bikes.setColorAt(i, new THREE.Color(r.color)); r.fresh = false; this.dirty = true; }
      const angle = r.angle ?? 0, ca = Math.cos(angle), sa = Math.sin(angle);
      const y = ground.groundHeight(r.x, r.z), fall = r.state === 'down', s = r.state;
      q.setFromAxisAngle(up, -angle);
      if (fall) q.multiply(tilt.setFromAxisAngle(fwd, Math.PI / 2));
      else if (s === 'parked') q.multiply(tilt.setFromAxisAngle(fwd, LEAN)); // on its kickstand
      const show = r.bike ? sc : zero;
      this.bikes.setMatrixAt(i, m.compose(pos.set(r.x, y + (fall ? 0.1 : 0), r.z), q, show));
      for (const [k, o] of [[0, 0.42], [1, -0.42]]) this.wheels.setMatrixAt(i * 2 + k, m.compose(pos.set(r.x + ca * o, y + (fall ? 0.1 : 0.33), r.z + sa * o), q, show));
      if (s === 'flee') this.crowd.pose(i, { x: r.x, y, z: r.z, angle, phase: r.phase, amount: 1, fall: 0, scale: r.scale, sitting: false });
      else if (s === 'parked') this.crowd.pose(i, { x: r.x - sa * 0.75, y, z: r.z + ca * 0.75, angle: angle - Math.PI / 2, phase: 0, amount: 0, fall: 0, scale: r.scale, sitting: false });
      else this.crowd.pose(i, { x: r.x - ca * 0.25, y: fall ? y : y + SEAT_Y - HIP * r.scale, z: r.z - sa * 0.25, angle, phase: r.phase, amount: 0, fall: fall ? 1 : 0, scale: r.scale, sitting: !fall });
    });
    this.bikes.instanceMatrix.needsUpdate = true;
    this.wheels.instanceMatrix.needsUpdate = true;
    if (this.dirty && this.bikes.instanceColor) { this.bikes.instanceColor.needsUpdate = true; this.dirty = false; }
    this.crowd.commit();
    for (const b of this.bubbles) if (b.anchor) b.update(dt, b.anchor.x, 2.1, b.anchor.z);
  }
}
