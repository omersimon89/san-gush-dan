// @ts-check
import * as THREE from 'three';
import { ROAD_RULES, cameraCheck, checkpointManned, checkpointVerdict, atRoadPoint } from './roadRules.js';
import { buildVehicle } from '../render/models/vehicleBuild.js';
import { buildNpcRig, animateNpc, placeNpc } from '../render/npcRig.js';
import { NPC_LOOKS } from '../characters/protagonists.js';
import { VEHICLES } from '../data/vehicles.js';
import { sign } from '../world/newRegionModels.js';
import { HE, fill } from '../ui/strings.he.js';

/**
 * The highways at run time (layout from world/layout/highwayStops.js, rules from roadRules.js):
 * - Pumps at the gas stations: F next to one with a car (yours, or the one you're in, stopped) = ₪60 for premium fuel,
 *   a wash and a partial repair; the car is quicker for a minute.
 * - Speed cameras: driving past one over the limit flashes and fines you (from the wallet; a fine can't go below ₪0).
 * - Checkpoints: manned part of the time (cones, a police car, an officer, a sign). Wanted? They spot you (more heat).
 *   Too fast? A minor crime (a warning first, like a bump). Slow and clean: a wave.
 * - Ben Gurion's service gate: the boom lifts as you come up to it (driving through it is still airside → ★★★★★).
 */
const CONFIG = { flashTime: 0.25, boomRange: 14, boomSpeed: 2.2, officerSpin: 0.6 };

export class Highway {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    const L = game.layout, scene = game.renderer.scene, Y = (x, z) => game.colliders.groundHeight(x, z);
    this.t = 0;
    this.cameras = (L.speedCameras ?? []).map((c) => ({ ...c, cd: 0, flash: this.#flashLight(scene, c, Y) }));
    this.checkpoints = (L.checkpoints ?? []).map((c, i) => ({ ...c, i, manned: false, passed: false, warned: false, view: this.#checkpointView(scene, c, Y) }));
    this.pumps = (L.stops ?? []).flatMap((s) => s.pumps.map((p) => ({ ...p, stop: s.key })));
    this.boom = L.airport?.gate ? this.#boom(scene, L.airport.gate) : null;
    this.boomOpen = 0;
    this.gateToast = false;
  }

  #flashLight(scene, c, Y) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    m.position.set(c.x, Y(c.x, c.z) + 4.4, c.z);
    m.visible = false;
    scene.add(m);
    return m;
  }

  /** The manned look: cones on the shoulder lines, a parked police car, an officer, a sign. Hidden while unmanned. */
  #checkpointView(scene, cp, Y) {
    const g = new THREE.Group();
    g.visible = false;
    scene.add(g);
    const cone = new THREE.ConeGeometry(0.22, 0.7, 8).translate(0, 0.35, 0), orange = new THREE.MeshLambertMaterial({ color: '#ff7a1a' });
    const cones = new THREE.InstancedMesh(cone, orange, cp.cones.length), m4 = new THREE.Matrix4();
    cp.cones.forEach((c, k) => { m4.makeTranslation(c.x, Y(c.x, c.z), c.z); cones.setMatrixAt(k, m4); });
    g.add(cones);
    const car = buildVehicle(/** @type {any} */ (VEHICLES.police));
    car.root.position.set(cp.car.x, Y(cp.car.x, cp.car.z), cp.car.z);
    car.root.rotation.y = -(cp.axis === 'z' ? Math.PI / 2 : 0);
    g.add(car.root);
    const rig = buildNpcRig('officer', NPC_LOOKS.officer);
    g.add(rig.root);
    const b = cp.booth, face = Math.atan2(cp.axis === 'z' ? 0 : cp.c - b.z, cp.axis === 'z' ? cp.c - b.x : 0);
    const ox = b.x + Math.cos(face) * 1.8, oz = b.z + Math.sin(face) * 1.8;
    placeNpc(rig, ox, Y(ox, oz), oz, face, 0);
    sign(g, HE.world.checkpointSign, b.x, Y(b.x, b.z) + 3.4, b.z, 3, 0.7, face, '#1d4e89', '#ffffff');
    return { g, rig, face, ox, oz };
  }

  #boom(scene, G) {
    const pivot = new THREE.Group();
    pivot.position.set(G.minX + 0.2, 1.1, G.z);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(G.maxX - G.minX - 0.4, 0.14, 0.14), new THREE.MeshLambertMaterial({ color: '#d62828' }));
    arm.position.x = (G.maxX - G.minX - 0.4) / 2;
    pivot.add(arm);
    scene.add(pivot);
    return pivot;
  }

  /** The pump the active player can use now (with a car to fill), or null. */
  #pump() {
    const g = this.game, p = g.crew.active, v = p.vehicle, b = v ? v.body : p.body;
    if (p.down || v?.plane || (v && Math.abs(v.body.forwardSpeed) > ROAD_RULES.pump.maxSpeed)) return null;
    const pump = this.pumps.find((q) => Math.hypot(q.x - b.x, q.z - b.z) < ROAD_RULES.pump.range + (v ? 1.5 : 0));
    return pump ? { pump, car: g.stores.garage.target() } : null;
  }

  prompt() {
    return this.#pump() ? fill(HE.toasts3.pumpPrompt, { n: ROAD_RULES.pump.price }) : '';
  }

  /** F at a pump. */
  tryUse() {
    const at = this.#pump();
    if (!at) return false;
    const g = this.game, P = ROAD_RULES.pump, v = at.car;
    if (!v) { g.hud.toast(HE.toasts3.pumpNoCar); return true; }
    if (v.fuelT > 0 && v.body.health >= v.spec.maxHealth) { g.hud.toast(HE.toasts3.pumpFull); return true; }
    if (!g.wallet.spend(P.price, 'fuel')) { g.hud.toast(HE.toasts3.pumpShort); return true; }
    v.body.health = Math.min(v.spec.maxHealth, v.body.health + v.spec.maxHealth * P.repair);
    if (!(v.fuelT > 0)) { v.spec.maxSpeed *= P.boost.speed; v.spec.accel *= P.boost.accel; }
    v.fuelT = P.boost.seconds;
    g.hud.toast(HE.toasts3.pumpDone, 4500);
    g.bus.emit('save:now');
    return true;
  }

  /** @param {number} dt */
  update(dt) {
    const g = this.game, p = g.crew.active, v = p.vehicle;
    this.t += dt;
    // Premium fuel wears off.
    for (const c of g.vehicles) if (c.fuelT > 0 && (c.fuelT -= dt) <= 0) { c.spec.maxSpeed /= ROAD_RULES.pump.boost.speed; c.spec.accel /= ROAD_RULES.pump.boost.accel; }
    const car = v && !v.plane ? v.body : null;
    for (const cam of this.cameras) {
      cam.flashT = Math.max(0, (cam.flashT ?? 0) - dt);
      if (!car) continue;
      const hit = cameraCheck(cam, car.x, car.z, car.forwardSpeed, dt);
      if (!hit) continue;
      cam.flashT = CONFIG.flashTime;
      const taken = g.wallet.fine(hit.fine, 'speedCamera');
      g.hud.flash('camera');
      g.hud.toast(fill(HE.toasts3.speedCamera, { speed: hit.kmh, limit: ROAD_RULES.camera.limitKmh, fine: taken || hit.fine }), 5000);
      g.bus.emit('speed:camera', { kmh: hit.kmh, fine: taken });
    }
    for (const cp of this.checkpoints) this.#checkpoint(cp, car);
    this.#gate(dt);
  }

  #checkpoint(cp, car) {
    const g = this.game, C = ROAD_RULES.checkpoint;
    cp.manned = checkpointManned(cp.i, this.t);
    if (!cp.manned || !car) { cp.passed = cp.warned = false; return; }
    if (!cp.warned && atRoadPoint(cp, car.x, car.z, C.warnAt) && !atRoadPoint(cp, car.x, car.z, C.reach)) {
      cp.warned = true;
      g.hud.toast(fill(HE.toasts3.checkpointAhead, { limit: C.limitKmh }), 3500);
    }
    const here = atRoadPoint(cp, car.x, car.z, C.reach);
    if (here && !cp.passed) {
      cp.passed = true;
      const verdict = checkpointVerdict(car.forwardSpeed, g.wanted.stars);
      if (verdict === 'spotted') { g.wanted.crime('checkpointSpotted', true); g.hud.toast(HE.toasts3.checkpointSpotted, 4000); }
      else if (verdict === 'run') { g.wanted.crime('checkpointRun', true); g.hud.toast(HE.toasts3.checkpointRun, 4000); }
      else g.hud.toast(HE.toasts3.checkpointWave, 3000);
    }
    if (!atRoadPoint(cp, car.x, car.z, C.warnAt)) cp.passed = cp.warned = false;
  }

  #gate(dt) {
    if (!this.boom) return;
    const g = this.game, G = g.layout.airport.gate, p = g.crew.active, b = p.vehicle ? p.vehicle.body : p.body;
    const near = Math.hypot(b.x - G.x, b.z - G.z) < CONFIG.boomRange;
    if (near && !this.gateToast && !p.vehicle?.plane) { this.gateToast = true; g.hud.toast(HE.toasts3.airportGate, 4000); }
    if (!near && Math.hypot(b.x - G.x, b.z - G.z) > CONFIG.boomRange * 3) this.gateToast = false;
    this.boomOpen = Math.max(0, Math.min(1, this.boomOpen + (near ? 1 : -1) * CONFIG.boomSpeed * dt));
  }

  /** @param {number} dt */
  sync(dt) {
    for (const cam of this.cameras) cam.flash.visible = cam.flashT > 0;
    const f = this.game.focus;
    for (const cp of this.checkpoints) {
      const V = cp.view;
      V.g.visible = cp.manned;
      if (!cp.manned || Math.hypot(cp.booth.x - f.x, cp.booth.z - f.z) > 160) continue;
      animateNpc(V.rig, dt, { phase: this.t, speed: 0, amount: 0 });
    }
    if (this.boom) this.boom.rotation.z = this.boomOpen * (Math.PI / 2 - 0.1);
  }

  /** Mini-map: pumps, cameras, manned checkpoints. */
  mapIcons() {
    return [
      ...(this.game.layout.stops ?? []).map((s) => ({ x: (s.rect.minX + s.rect.maxX) / 2, z: (s.rect.minZ + s.rect.maxZ) / 2, kind: 'fuel' })),
      ...this.cameras.map((c) => ({ x: c.x, z: c.z, kind: 'camera' })),
      ...this.checkpoints.filter((c) => c.manned).map((c) => ({ x: c.booth.x, z: c.booth.z, kind: 'checkpoint' })),
    ];
  }
}
