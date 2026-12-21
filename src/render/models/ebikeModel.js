// @ts-check
import * as THREE from 'three';

/**
 * Daniel's courier e-bike: fat battery, rear rack with a blue delivery cube, front basket (Chop rides there).
 * Faces +X, origin on the ground. Everything sits in `chassis` so the whole bike leans into turns.
 * @param {import('../../data/vehicles.js').VehicleSpec} spec @param {string} [color]
 */
export function buildEbike(spec, color = spec.color) {
  const lam = (opts) => new THREE.MeshLambertMaterial(opts);
  const paint = lam({ color });
  const mats = {
    paint,
    tire: lam({ color: '#141414' }),
    metal: lam({ color: '#a7adb4' }),
    seat: lam({ color: '#1a1a1a' }),
    bag: lam({ color: '#00a6d6' }),
    bagLid: lam({ color: '#0089b3' }),
    wicker: lam({ color: '#8b6b3e' }),
    head: lam({ color: '#fffbe8', emissive: '#58533a' }),
    tail: lam({ color: '#8a1010', emissive: '#300000' }),
  };
  const r = spec.wheelRadius;
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);
  /** @param {THREE.Object3D} parent @param {THREE.BufferGeometry} geo @param {THREE.Material} mat */
  const add = (parent, geo, mat, x, y, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  /** A tube from (x1,y1) to (x2,y2) in the bike's side plane. */
  const beam = (parent, x1, y1, x2, y2, t = 0.05, mat = paint) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const m = add(parent, box(len, t, t), mat, (x1 + x2) / 2, (y1 + y2) / 2);
    m.rotation.z = Math.atan2(y2 - y1, x2 - x1);
    return m;
  };

  const wheelGeo = new THREE.CylinderGeometry(r, r, 0.07, 14).rotateX(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(r * 0.7, r * 0.7, 0.075, 10).rotateX(Math.PI / 2);
  const makeWheel = (parent, x) => {
    const w = add(parent, wheelGeo, mats.tire, x, r);
    add(w, hubGeo, mats.metal, 0, 0);
    return w;
  };

  // Frame.
  beam(chassis, -0.2, 0.82, 0.45, 0.86);
  beam(chassis, 0.45, 0.82, -0.05, 0.36, 0.07);
  beam(chassis, -0.2, 0.86, -0.05, 0.36);
  beam(chassis, -0.05, 0.36, -0.62, r, 0.04);
  beam(chassis, -0.2, 0.82, -0.62, r, 0.04);
  add(chassis, box(0.42, 0.13, 0.13), mats.seat, 0.2, 0.6).rotation.z = -0.75; // battery
  add(chassis, box(0.28, 0.06, 0.15), mats.seat, -0.22, 0.9);
  add(chassis, box(0.42, 0.03, 0.22), mats.metal, -0.5, 0.8);
  add(chassis, box(0.44, 0.42, 0.42), mats.bag, -0.5, 1.03);
  add(chassis, box(0.45, 0.05, 0.43), mats.bagLid, -0.5, 1.25);
  add(chassis, box(0.03, 0.06, 0.12), mats.tail, -0.73, 0.83);
  const rear = makeWheel(chassis, -0.62);
  const rearPivot = new THREE.Group(); // rear wheel doesn't steer; kept for a uniform wheel list
  chassis.add(rearPivot);

  // Steering assembly: fork, handlebar, lamp, basket — all turn together.
  const front = new THREE.Group();
  front.position.set(0.55, 0, 0);
  chassis.add(front);
  beam(front, 0.07, r, -0.05, 0.95, 0.045, mats.metal);
  add(front, box(0.05, 0.05, 0.62), mats.seat, -0.06, 1.02);
  add(front, box(0.06, 0.07, 0.1), mats.head, 0.02, 0.9);
  add(front, box(0.3, 0.17, 0.32), mats.wicker, 0.16, 0.9);
  const basket = new THREE.Object3D();
  basket.position.set(0.16, 0.98, 0);
  front.add(basket);
  const frontWheel = makeWheel(front, 0.07);

  return {
    root, chassis, mats, basket,
    wheels: [{ pivot: front, wheel: frontWheel, front: true }, { pivot: rearPivot, wheel: rear, front: false }],
  };
}
