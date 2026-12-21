// @ts-check
import * as THREE from 'three';
import { buildCharacter, animateCharacter } from './characterModel.js';
import { NPC_LOOKS } from '../../characters/protagonists.js';
import { headlightMaterial } from './carDressing.js';
import { beacon } from './carModels.js';
import { PEDESTRIANS } from '../../data/police.js';

/**
 * Two wheels: the motorcycle (the riot unit's, and the civilian scooter in traffic, each with its rider) and the
 * plain bicycle (Yom Kippur's, the one you take from a kid). Faces +X, origin on the ground; everything sits in
 * `chassis` so it leans into turns; the front fork group steers.
 */

const lam = (o) => new THREE.MeshLambertMaterial(o);
let S = null;
const shared = () => (S ??= { tire: lam({ color: '#141414' }), metal: lam({ color: '#a9afb6' }), black: lam({ color: '#1a1a1a' }), seat: lam({ color: '#222222' }), spoke: lam({ color: '#c8ccd1' }), glass: lam({ color: '#9fb7c9', transparent: true, opacity: 0.6 }) });

/** @param {THREE.Object3D} parent @param {THREE.BufferGeometry} geo @param {THREE.Material} mat */
function add(parent, geo, mat, x, y, z = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = true;
  parent.add(m);
  return m;
}
/** A tube from (x1, y1) to (x2, y2) in the side plane. */
function tube(parent, x1, y1, x2, y2, r, mat, z = 0) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  return add(parent, new THREE.CylinderGeometry(r, r, len, 6), mat, (x1 + x2) / 2, (y1 + y2) / 2, z, Math.atan2(y2 - y1, x2 - x1) - Math.PI / 2);
}
/** A spoked wheel (bicycle) or a cast one (motorcycle), axle along z, spinning about z. */
function wheel(parent, x, r, width, spokes) {
  const M = shared(), w = new THREE.Group();
  w.position.set(x, r, 0);
  parent.add(w);
  add(w, new THREE.TorusGeometry(r - width / 2, width / 2, 6, 22), M.tire, 0, 0);
  if (spokes) for (let k = 0; k < 8; k++) add(w, new THREE.CylinderGeometry(0.006, 0.006, (r - width) * 2, 3), M.spoke, 0, 0, 0, (k / 8) * Math.PI);
  else add(w, new THREE.CylinderGeometry(r * 0.6, r * 0.6, 0.08, 10).rotateX(Math.PI / 2), M.metal, 0, 0);
  add(w, new THREE.CylinderGeometry(0.03, 0.03, 0.12, 6).rotateX(Math.PI / 2), M.black, 0, 0);
  return w;
}

/**
 * A plain city bicycle. The kids' bikes come in bright colors.
 * @param {import('../../data/vehicles.js').VehicleSpec} spec @param {string} [color]
 */
export function buildBicycle(spec, color = spec.color) {
  const M = shared(), paint = lam({ color }), tail = lam({ color: '#8a1010', emissive: '#300000' });
  const r = spec.wheelRadius, root = new THREE.Group(), chassis = new THREE.Group();
  root.add(chassis);
  const bb = [0.0, 0.3], seatTop = [-0.2, 0.86], head = [0.42, 0.84];
  tube(chassis, bb[0], bb[1], seatTop[0], seatTop[1], 0.022, paint);           // seat tube
  tube(chassis, bb[0], bb[1], head[0], head[1] - 0.06, 0.026, paint);          // down tube
  tube(chassis, seatTop[0] + 0.02, seatTop[1] - 0.06, head[0], head[1], 0.022, paint); // top tube
  for (const z of [-0.06, 0.06]) {
    tube(chassis, bb[0], bb[1], -0.52, r, 0.012, paint, z);                     // chain stays
    tube(chassis, seatTop[0], seatTop[1] - 0.06, -0.52, r, 0.012, paint, z);     // seat stays
  }
  add(chassis, new THREE.BoxGeometry(0.24, 0.05, 0.12), M.seat, seatTop[0] - 0.02, seatTop[1] + 0.06);
  add(chassis, new THREE.CylinderGeometry(0.09, 0.09, 0.03, 10).rotateX(Math.PI / 2), M.metal, bb[0], bb[1], 0.06); // chainring
  for (const s of [-1, 1]) add(chassis, new THREE.BoxGeometry(0.09, 0.02, 0.06), M.black, bb[0] + s * 0.13, bb[1] - s * 0.05, s * 0.12);
  add(chassis, new THREE.BoxGeometry(0.03, 0.05, 0.06), tail, -0.42, 0.62);
  const rear = wheel(chassis, -0.52, r, 0.045, true);
  const rearPivot = new THREE.Group();
  chassis.add(rearPivot);
  const front = new THREE.Group();
  front.position.set(0.5, 0, 0);
  chassis.add(front);
  for (const z of [-0.05, 0.05]) tube(front, 0.02, r, -0.08, 0.86, 0.014, M.metal, z);
  add(front, new THREE.CylinderGeometry(0.014, 0.014, 0.56, 6).rotateX(Math.PI / 2), M.black, -0.1, 1.0);
  tube(front, -0.08, 0.86, -0.1, 1.0, 0.016, M.metal);
  add(front, new THREE.BoxGeometry(0.05, 0.05, 0.06), headlightMaterial(), 0.0, 0.84);
  const frontWheel = wheel(front, 0.02, r, 0.045, true);
  return { root, chassis, mats: { paint, tail }, wheels: [{ pivot: front, wheel: frontWheel, front: true }, { pivot: rearPivot, wheel: rear, front: false }] };
}

/**
 * A motorcycle with its rider: the riot unit's (spec.model 'moto') or a civilian scooter in traffic.
 * @param {import('../../data/vehicles.js').VehicleSpec} spec @param {string} [color]
 */
export function buildMotorcycle(spec, color = spec.color) {
  const M = shared(), paint = lam({ color }), tail = lam({ color: '#8a1010', emissive: '#300000' });
  const r = spec.wheelRadius, police = spec.model === 'moto', root = new THREE.Group(), chassis = new THREE.Group();
  root.add(chassis);
  add(chassis, new THREE.BoxGeometry(0.62, 0.3, 0.34), paint, 0.06, 0.66);                 // tank / body
  add(chassis, new THREE.BoxGeometry(0.5, 0.26, 0.3), paint, -0.42, 0.62, 0, 0.18);         // tail section
  add(chassis, new THREE.BoxGeometry(0.62, 0.09, 0.28), M.seat, -0.25, 0.84);              // seat
  add(chassis, new THREE.BoxGeometry(0.36, 0.3, 0.26), M.black, 0.02, 0.38);               // engine
  tube(chassis, -0.1, 0.32, -0.66, 0.38, 0.045, M.metal, 0.17);                            // exhaust
  add(chassis, new THREE.BoxGeometry(0.04, 0.07, 0.16), tail, -0.68, 0.78);
  tube(chassis, -0.2, 0.42, -0.72, r, 0.03, M.metal, 0.1);                                 // swingarm
  const rear = wheel(chassis, -0.72, r, 0.12, false);
  const rearPivot = new THREE.Group();
  chassis.add(rearPivot);
  const front = new THREE.Group();
  front.position.set(0.72, 0, 0);
  chassis.add(front);
  for (const z of [-0.08, 0.08]) tube(front, 0, r, -0.22, 0.98, 0.025, M.metal, z);
  add(front, new THREE.BoxGeometry(0.3, 0.34, 0.4), paint, -0.12, 0.96, 0, -0.35);          // fairing
  add(front, new THREE.BoxGeometry(0.04, 0.22, 0.32), M.glass, -0.2, 1.2, 0, -0.5);         // windscreen
  add(front, new THREE.BoxGeometry(0.05, 0.1, 0.16), headlightMaterial(), 0.04, 0.92);
  add(front, new THREE.CylinderGeometry(0.016, 0.016, 0.66, 6).rotateX(Math.PI / 2), M.black, -0.26, 1.06);
  const frontWheel = wheel(front, 0, r, 0.12, false);
  if (police) beacon(chassis, -0.6, 1.12);
  const look = police ? NPC_LOOKS.riot : civilianLook();
  const rider = buildCharacter(look);
  rider.root.position.set(-0.25, 0.84 - 0.87, 0);
  animateCharacter(rider, 0, 0, false, { sitting: true });
  chassis.add(rider.root);
  return { root, chassis, mats: { paint, tail }, wheels: [{ pivot: front, wheel: frontWheel, front: true }, { pivot: rearPivot, wheel: rear, front: false }], siren: police };
}

/** A scooter rider: own clothes, a helmet (the cap). */
function civilianLook() {
  const P = PEDESTRIANS, pick = (l) => l[Math.floor(Math.random() * l.length)];
  return { skin: pick(P.skins), hair: pick(P.hair), shirt: pick(['#1d3557', '#e63946', '#f1faee', '#2a9d8f', '#3a3a3a']), pants: '#2b2d31', shoes: '#111111', accent: pick(['#111111', '#f4f4f4', '#c1121f']), sunglasses: false, belly: 0.04, sleeves: true, cap: true };
}
