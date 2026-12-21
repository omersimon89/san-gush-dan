// @ts-check
import * as THREE from 'three';
import { canvasTexture, HEBREW_FONT } from '../materials.js';

/**
 * A tired gray 2008 Mazda 3 sedan, low-poly. Faces +X, origin on the ground at the car's center.
 * Beater details: primer-gray rear-left door, one missing hubcap, yellow Israeli plates.
 * @param {import('../../data/vehicles.js').VehicleSpec} spec @param {string} [color]
 */
export function buildMazda3(spec, color = spec.color) {
  const lam = (opts) => new THREE.MeshLambertMaterial(opts);
  const paint = lam({ color });
  const mats = {
    paint,
    primer: lam({ color: '#6c6e70' }),
    glass: lam({ color: '#22303e' }),
    black: lam({ color: '#161616' }),
    chrome: lam({ color: '#c7cbd0' }),
    head: lam({ color: '#fffbe8', emissive: '#58533a' }),
    tail: lam({ color: '#8a1010', emissive: '#300000' }),
    plate: lam({ map: plateTexture() }),
  };
  const L = spec.length, W = spec.width, r = spec.wheelRadius;

  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);
  /** @param {THREE.BufferGeometry} geo @param {THREE.Material} mat */
  const add = (geo, mat, x, y, z, parent = chassis) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  add(box(L, 0.52, W), paint, 0, 0.62, 0);
  add(box(1.05, 0.2, W * 0.96), paint, 1.68, 0.93, 0).rotation.z = -0.13;
  add(box(0.85, 0.18, W * 0.96), paint, -1.78, 0.95, 0);

  // Cabin: a box whose top is pulled in for a raked windshield and rear glass.
  const cabin = box(2.5, 0.55, 1.6);
  const pos = cabin.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > 0) {
      pos.setX(i, pos.getX(i) > 0 ? pos.getX(i) - 0.62 : pos.getX(i) + 0.42);
      pos.setZ(i, pos.getZ(i) * 0.86);
    }
  }
  cabin.computeVertexNormals();
  add(cabin, mats.glass, -0.15, 1.155, 0);
  add(box(1.42, 0.06, 1.36), paint, -0.25, 1.45, 0);

  add(box(0.18, 0.3, W * 0.98), paint, 2.27, 0.5, 0);
  add(box(0.18, 0.32, W * 0.98), paint, -2.27, 0.52, 0);
  add(box(0.04, 0.12, 0.62), mats.black, 2.37, 0.76, 0);
  add(box(0.04, 0.1, 1.0), mats.black, 2.37, 0.4, 0);
  add(box(0.02, 0.12, 0.5), mats.plate, 2.375, 0.57, 0);
  add(box(0.02, 0.12, 0.5), mats.plate, -2.375, 0.62, 0).rotation.y = Math.PI;
  for (const s of [-1, 1]) {
    add(box(0.06, 0.12, 0.4), mats.head, 2.3, 0.8, s * 0.6);
    add(box(0.06, 0.16, 0.42), mats.tail, -2.3, 0.84, s * 0.6);
    add(box(0.14, 0.1, 0.18), paint, 0.72, 1.0, s * 0.96);
  }
  // Primer-gray replacement door, rear left (left = -Z when facing +X).
  add(box(1.0, 0.46, 0.02), mats.primer, -0.55, 0.66, -(W / 2 + 0.006));

  const wheelGeo = new THREE.CylinderGeometry(r, r, 0.22, 12).rotateX(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.235, 8).rotateX(Math.PI / 2);
  const wheels = [];
  for (const [x, z, front] of /** @type {[number, number, boolean][]} */ ([[1.4, -0.78, true], [1.4, 0.78, true], [-1.4, -0.78, false], [-1.4, 0.78, false]])) {
    const pivot = new THREE.Group();
    pivot.position.set(x, r, z);
    root.add(pivot);
    const wheel = add(wheelGeo, mats.black, 0, 0, 0, pivot);
    if (!(x < 0 && z < 0)) add(hubGeo, mats.chrome, 0, 0, 0, wheel); // rear-left hubcap: gone since 2016
    wheels.push({ pivot, wheel, front });
  }
  return { root, chassis, wheels, mats };
}

/** Yellow Israeli plate (shared by the imported Mazda model). */
export function plateTexture() {
  return canvasTexture(256, 64, (g, w, h) => {
    g.fillStyle = '#f5cc16'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1d4fa0'; g.fillRect(0, 0, 34, h);
    g.fillStyle = '#ffffff'; g.font = `700 16px ${HEBREW_FONT}`; g.textAlign = 'center'; g.fillText('IL', 17, h - 10);
    g.fillStyle = '#111111'; g.font = `700 40px ${HEBREW_FONT}`; g.textBaseline = 'middle';
    g.fillText('38-238-38', 145, h / 2 + 2);
    g.strokeStyle = '#111'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3);
  });
}
