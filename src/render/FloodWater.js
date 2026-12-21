// @ts-check
import * as THREE from 'three';
import { floodWave, floatPose, zoneLevel } from '../physics/Water.js';

/**
 * The Rain Flood's water, drawn: one rippling surface per flood zone (vertices follow floodWave, a muddy texture
 * that drifts with the current, shiny highlights), foam along the walls, around the bridge piers and where the
 * water laps up the ramps, floating junk (crates, barrels, cones, white plastic chairs) carried by the current,
 * and splashes (Points) that the flood event emits around anything moving through the water.
 */
const CONFIG = {
  cell: 3, tile: 5, foamW: 1.8, calmUntil: 0.35,
  debris: 26, debrisKinds: ['crate', 'barrel', 'cone', 'chair'], debrisMin: 0.35,
  splashes: 320, gravity: 9, splashLife: [0.5, 0.9],
};

/** A murky, streaky water tile with foam flecks (canvas texture). */
function waterTexture(foam) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  if (foam) { g.clearRect(0, 0, 256, 256); } else { g.fillStyle = '#7d6c48'; g.fillRect(0, 0, 256, 256); }
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < (foam ? 220 : 160); i++) {
    const x = r() * 256, y = r() * 256, w = 10 + r() * (foam ? 30 : 60);
    g.strokeStyle = foam ? `rgba(255,255,255,${0.5 + r() * 0.5})` : `rgba(${210 + r() * 40},${200 + r() * 40},${160 + r() * 40},${0.25 + r() * 0.3})`;
    g.lineWidth = foam ? 2 + r() * 5 : 1 + r() * 3;
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + w * 0.3, y - 4, x + w * 0.7, y + 4, x + w, y); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class FloodWater {
  /**
   * @param {THREE.Scene} scene @param {import('../physics/Water.js').Water} water
   * @param {(x:number, z:number) => number} ground the lowest ground at a point (the trench floor under bridges)
   * @param {any} layout
   */
  constructor(scene, water, ground, layout) {
    this.water = water; this.ground = ground; this.t = 0;
    this.group = new THREE.Group();
    this.group.name = 'flood';
    this.group.visible = false;
    scene.add(this.group);
    this.tex = waterTexture(false);
    this.foamTex = waterTexture(true);
    const mat = new THREE.MeshPhongMaterial({ color: '#a08d62', map: this.tex, specular: '#f4f0e0', shininess: 70, emissive: '#241d10',
      transparent: true, opacity: 0.94, depthWrite: false });
    const foamMat = new THREE.MeshBasicMaterial({ map: this.foamTex, transparent: true, opacity: 0.85, depthWrite: false });
    this.zones = water.zones.map((zone) => {
      const w = zone.maxX - zone.minX, d = zone.maxZ - zone.minZ;
      const geo = new THREE.PlaneGeometry(w, d, Math.ceil(w / CONFIG.cell), Math.ceil(d / CONFIG.cell)).rotateX(-Math.PI / 2);
      geo.translate((zone.minX + zone.maxX) / 2, 0, (zone.minZ + zone.maxZ) / 2);
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = 2; m.frustumCulled = false;
      this.group.add(m);
      // Foam strips: along both long walls, plus one across the water line on each ramp (moved every frame).
      const alongZ = d > w, foam = [];
      const strip = (sw, sd) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(sw, sd).rotateX(-Math.PI / 2), foamMat); f.renderOrder = 3; this.group.add(f); return f; };
      for (const side of [0, 1]) {
        const f = alongZ ? strip(CONFIG.foamW, d) : strip(w, CONFIG.foamW);
        f.userData.at = alongZ ? { x: side ? zone.maxX - CONFIG.foamW / 2 : zone.minX + CONFIG.foamW / 2, z: (zone.minZ + zone.maxZ) / 2 } : { x: (zone.minX + zone.maxX) / 2, z: side ? zone.maxZ - CONFIG.foamW / 2 : zone.minZ + CONFIG.foamW / 2 };
        foam.push(f);
      }
      const shore = alongZ ? [strip(w, 2.2), strip(w, 2.2)] : [];
      return { zone, m, base: Float32Array.from(geo.attributes.position.array), foam, shore };
    });
    // Foam rings around the bridge piers in the Ayalon.
    const A = layout?.ayalon;
    this.piers = (A?.bridges ?? []).map((/** @type {any} */ b) => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 2.4, 18).rotateX(-Math.PI / 2), foamMat);
      ring.scale.set(1, 1, ((b.z1 - b.z0) - 3) / 2.4);
      ring.position.set((A.x0 + A.x1) / 2, 0, (b.z0 + b.z1) / 2);
      ring.renderOrder = 3;
      this.group.add(ring);
      return ring;
    });
    this.#buildDebris();
    this.#buildSplashes(scene);
  }

  #buildDebris() {
    const kinds = {
      crate: [new THREE.BoxGeometry(0.8, 0.5, 0.6), new THREE.MeshLambertMaterial({ color: '#a87b47' })],
      barrel: [new THREE.CylinderGeometry(0.32, 0.32, 0.9, 10).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#2f6fb0' })],
      cone: [new THREE.ConeGeometry(0.25, 0.7, 8).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#ff7a1a' })],
      chair: [new THREE.BoxGeometry(0.55, 0.45, 0.5), new THREE.MeshLambertMaterial({ color: '#f4f4f0' })], // a white plastic chair, upside down
    };
    const zone = this.water.zones.find((z) => z.key === 'ayalon') ?? this.water.zones[0];
    this.debris = [];
    this.debrisMeshes = {};
    const per = Math.ceil(CONFIG.debris / CONFIG.debrisKinds.length);
    for (const k of CONFIG.debrisKinds) {
      const [geo, mat] = kinds[k];
      const im = new THREE.InstancedMesh(geo, mat, per);
      im.frustumCulled = false;
      this.group.add(im);
      this.debrisMeshes[k] = im;
      for (let i = 0; i < per; i++) this.debris.push({ kind: k, i, zone, ...this.#spot(zone), spin: Math.random() * 6, rate: (Math.random() - 0.5) * 0.8, speed: 0.7 + Math.random() * 0.6 });
    }
  }

  /** A random spot in a zone (away from the walls). */
  #spot(zone) {
    return { x: zone.minX + 2 + Math.random() * (zone.maxX - zone.minX - 4), z: zone.minZ + Math.random() * (zone.maxZ - zone.minZ) };
  }

  #buildSplashes(scene) {
    const n = CONFIG.splashes;
    this.drops = Array.from({ length: n }, () => ({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0 }));
    this.next = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#e8f1f4', size: 0.22, transparent: true, opacity: 0.9, depthWrite: false }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  /** Throw up spray at a point: `power` ~ the speed of what hit the water (m/s). */
  splash(x, y, z, power, count = 6) {
    for (let k = 0; k < count; k++) {
      const d = this.drops[this.next]; this.next = (this.next + 1) % this.drops.length;
      const a = Math.random() * Math.PI * 2, s = 0.5 + Math.random() * power * 0.25;
      Object.assign(d, { x, y, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 1.5 + Math.random() * power * 0.35, life: CONFIG.splashLife[0] + Math.random() * (CONFIG.splashLife[1] - CONFIG.splashLife[0]) });
    }
  }

  /** How wavy the water is now (calm while it's still a puddle). */
  get calm() { return Math.min(1, this.water.flood / CONFIG.calmUntil); }

  /** @param {number} dt */
  update(dt) {
    const f = this.water.flood, on = f > 0.01;
    this.t += dt;
    this.group.visible = on;
    this.#updateSplashes(dt);
    if (!on) return;
    const t = this.t, calm = this.calm;
    for (const Z of this.zones) {
      const level = zoneLevel(Z.zone, f), pos = Z.m.geometry.attributes.position, arr = /** @type {Float32Array} */ (pos.array);
      for (let i = 0; i < arr.length; i += 3) arr[i + 1] = level + floodWave(Z.base[i], Z.base[i + 2], t, calm);
      pos.needsUpdate = true;
      Z.m.geometry.computeVertexNormals();
      for (const fo of Z.foam) fo.position.set(fo.userData.at.x, level + 0.03, fo.userData.at.z);
      // Where the surface meets each ramp: scan along the zone for the first dry floor from either end.
      if (Z.shore.length) {
        const cx = (Z.zone.minX + Z.zone.maxX) / 2;
        const edge = (from, step) => { for (let z = from; Math.abs(z - from) < 200; z += step) if (this.ground(cx, z) < level) return z; return from; };
        Z.shore[0].position.set(cx, level + 0.04, edge(Z.zone.minZ, 1));
        Z.shore[1].position.set(cx, level + 0.04, edge(Z.zone.maxZ, -1));
      }
    }
    // The texture drifts with the current (the Ayalon's, the main river here).
    const cur = this.water.currentAt((this.water.zones[0].minX + this.water.zones[0].maxX) / 2, (this.water.zones[0].minZ + this.water.zones[0].maxZ) / 2);
    this.tex.offset.x -= (cur.x * dt) / CONFIG.tile; this.tex.offset.y += (cur.z * dt) / CONFIG.tile;
    this.foamTex.offset.y += (cur.z * 1.6 * dt) / CONFIG.tile; this.foamTex.offset.x += 0.05 * dt;
    const ay = this.water.zones.find((z) => z.key === 'ayalon');
    for (const p of this.piers) { p.position.y = ay ? zoneLevel(ay, f) + 0.05 : -99; p.rotation.y = Math.sin(t * 2) * 0.03; }
    this.#updateDebris(dt, f, calm);
  }

  #updateDebris(dt, f, calm) {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    for (const d of this.debris) {
      const level = zoneLevel(d.zone, f), cur = this.water.currentAt(d.x, d.z);
      d.x += (cur.x * d.speed + Math.sin(this.t * 0.7 + d.spin) * 0.15) * dt;
      d.z += cur.z * d.speed * dt;
      d.spin += d.rate * dt;
      // Swept off one end (or stranded where the floor is above the water): back in upstream.
      const wet = level - this.ground(d.x, d.z) > CONFIG.debrisMin;
      if (d.z < d.zone.minZ || d.z > d.zone.maxZ || (!wet && f > 0.5)) Object.assign(d, this.#spot(d.zone), cur.z < 0 ? { z: d.zone.maxZ - Math.random() * 40 } : {});
      const fp = floatPose(level, d.x, d.z, this.t, calm);
      const shown = wet && f > 0.2;
      p.set(d.x, fp.y + 0.15, d.z);
      e.set(fp.roll, d.spin, fp.pitch);
      q.setFromEuler(e);
      m4.compose(p, q, shown ? s : new THREE.Vector3(0, 0, 0));
      this.debrisMeshes[d.kind].setMatrixAt(d.i, m4);
    }
    for (const k in this.debrisMeshes) this.debrisMeshes[k].instanceMatrix.needsUpdate = true;
  }

  #updateSplashes(dt) {
    const a = /** @type {THREE.BufferAttribute} */ (this.points.geometry.attributes.position), arr = /** @type {Float32Array} */ (a.array);
    let any = false;
    this.drops.forEach((d, i) => {
      if (d.life > 0) {
        d.life -= dt; d.vy -= CONFIG.gravity * dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        any = true;
      }
      const alive = d.life > 0;
      arr[i * 3] = d.x; arr[i * 3 + 1] = alive ? d.y : -999; arr[i * 3 + 2] = d.z;
    });
    this.points.visible = any;
    if (any) a.needsUpdate = true;
  }
}
