// @ts-check
import * as THREE from 'three';
import { KnockableProp } from '../physics/KnockableProp.js';
import { materials } from '../render/materials.js';
import { propParts } from '../render/models/props.js';

/**
 * Temporary roadworks from Avi's Kombina Call: a red-white barrier (solid, blocks cars)
 * flanked by traffic cones (cars send them flying). Everything packs itself up after a while.
 */
const CONFIG = { life: 25, sink: 1, barrierHalf: 1.0, conesAt: [-3.4, -2.4, 2.4, 3.4], piece: 0.38 };

export class Roadworks {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    const M = materials();
    this.coneParts = propParts(M).cone;
    this.barrierGeo = new THREE.BoxGeometry(1.95, 0.95, 0.55).translate(0, 0.475, 0);
    this.red = new THREE.MeshLambertMaterial({ color: '#d32f2f' });
    this.white = new THREE.MeshLambertMaterial({ color: '#f7f7f4' });
    /** @type {{kind:'cone'|'barrier', mesh:THREE.Object3D, life:number, prop?:KnockableProp, boxes?:any[], y:number}[]} */
    this.items = [];
  }

  /** Close the road at (x, z) across the direction `heading`. */
  spawnLine(x, z, heading) {
    const g = this.game, col = g.colliders;
    const px = -Math.sin(heading), pz = Math.cos(heading);
    let k = 0;
    for (const o of [-CONFIG.barrierHalf, CONFIG.barrierHalf]) {
      const cx = x + px * o, cz = z + pz * o;
      if (col.resolveCircle(cx, cz, 0.3, 0).hit) continue;
      const y = col.groundHeight(cx, cz);
      const mesh = new THREE.Mesh(this.barrierGeo, k++ % 2 ? this.white : this.red);
      mesh.position.set(cx, y, cz);
      mesh.rotation.y = -(heading + Math.PI / 2);
      mesh.castShadow = mesh.receiveShadow = true;
      g.renderer.scene.add(mesh);
      const boxes = [-0.65, 0, 0.65].map((s) => {
        const bx = cx + px * s, bz = cz + pz * s, h = CONFIG.piece;
        return col.addBox({ minX: bx - h, maxX: bx + h, minZ: bz - h, maxZ: bz + h, height: y + 1, tag: 'roadworks' });
      });
      this.items.push({ kind: 'barrier', mesh, life: CONFIG.life, boxes, y });
    }
    for (const o of CONFIG.conesAt) {
      const cx = x + px * o, cz = z + pz * o;
      if (col.resolveCircle(cx, cz, 0.25, 0).hit) continue;
      const y = col.groundHeight(cx, cz);
      const mesh = new THREE.Group();
      for (const p of this.coneParts) {
        const m = new THREE.Mesh(p.geo, p.mat);
        if (p.local) m.applyMatrix4(p.local);
        m.castShadow = true;
        mesh.add(m);
      }
      mesh.rotation.order = 'YXZ';
      g.renderer.scene.add(mesh);
      this.items.push({ kind: 'cone', mesh, life: CONFIG.life, prop: new KnockableProp(cx, cz, y), y });
    }
  }

  /** @param {number} dt */
  update(dt) {
    const g = this.game;
    for (const it of this.items) {
      it.life -= dt;
      const prop = it.prop;
      if (!prop) continue;
      prop.step(dt, g.colliders);
      for (const v of g.vehicles) {
        const b = v.body, speed = Math.hypot(b.vx, b.vz);
        if (speed < 1.5) continue;
        if (b.circles().some((c) => Math.hypot(c.x - prop.x, c.z - prop.z) < c.r + prop.radius)) {
          prop.kick(b.vx, b.vz);
          b.vx *= 0.97; b.vz *= 0.97;
        }
      }
      for (const p of g.crew.players) {
        if (p.vehicle || p.down || p.body.speed < 2) continue;
        if (Math.hypot(p.body.x - prop.x, p.body.z - prop.z) < p.body.radius + prop.radius) prop.kick(p.body.vx * 0.8, p.body.vz * 0.8);
      }
    }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.life > 0) continue;
      it.boxes?.forEach((b) => g.colliders.removeBox(b));
      it.mesh.removeFromParent();
      this.items.splice(i, 1);
    }
  }

  /** @param {number} dt */
  sync(dt) {
    for (const it of this.items) {
      const sink = it.life < CONFIG.sink ? (CONFIG.sink - it.life) * 1.2 : 0;
      if (it.prop) {
        it.mesh.position.set(it.prop.x, it.prop.y - sink, it.prop.z);
        it.mesh.rotation.set(0, -it.prop.yaw, -it.prop.tip);
      } else {
        it.mesh.position.y = it.y - sink;
      }
    }
  }
}
