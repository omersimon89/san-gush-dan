// @ts-check
import * as THREE from 'three';
import { canvasTexture, HEBREW_FONT } from '../materials.js';
import { buildCharacter, animateCharacter } from './characterModel.js';
import { NPC_LOOKS } from '../../characters/protagonists.js';
import { HE } from '../../ui/strings.he.js';

/**
 * AI vehicles: traffic sedan, police patrol car, special-unit van, riot motorcycle.
 * Each car body is baked into ONE vertex-colored mesh (one draw call) + 4 wheels + tail lights.
 * Same shape as the Mazda's model: { root, chassis, wheels[], mats{paint, tail}, siren? }. Faces +X.
 */

/** @typedef {{w:number, h:number, d:number, x:number, y:number, z:number, c:string, rz?:number, taper?:number}} Part */

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();

/** Merge colored boxes into one geometry with vertex colors. @param {Part[]} parts */
export function bake(parts) {
  const pos = [], nor = [], col = [];
  const color = new THREE.Color();
  for (const p of parts) {
    const g = new THREE.BoxGeometry(p.w, p.h, p.d).toNonIndexed();
    if (p.taper) {
      const a = g.attributes.position;
      for (let i = 0; i < a.count; i++) if (a.getY(i) > 0) { a.setX(i, a.getX(i) * p.taper); a.setZ(i, a.getZ(i) * 0.88); }
      g.computeVertexNormals();
    }
    g.applyMatrix4(_m.compose(_p.set(p.x, p.y, p.z), _q.setFromEuler(_e.set(0, 0, p.rz ?? 0)), _s));
    color.set(p.c);
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) col.push(color.r, color.g, color.b);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

let shared = null;
function sharedParts() {
  if (shared) return shared;
  const lam = (o) => new THREE.MeshLambertMaterial(o);
  const label = canvasTexture(256, 64, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1d4fa0'; g.font = `800 40px ${HEBREW_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    g.fillText(HE.world.police, w / 2, h / 2 + 2);
  });
  shared = {
    wheel: lam({ color: '#141414' }),
    wheelGeo: new Map(),
    red: lam({ color: '#ff2a2a', emissive: '#ff0000', emissiveIntensity: 0.2 }),
    blue: lam({ color: '#2a6bff', emissive: '#0040ff', emissiveIntensity: 0.2 }),
    label: lam({ map: label }),
    labelGeo: new THREE.PlaneGeometry(1.1, 0.28),
  };
  return shared;
}

/** Blink every police light bar in the city (they share materials). @param {number} time */
export function blinkSirens(time) {
  const S = sharedParts(), on = Math.floor(time * 5) % 2 === 0;
  S.red.emissiveIntensity = on ? 2 : 0.15;
  S.blue.emissiveIntensity = on ? 0.15 : 2;
}

/**
 * Israeli-police dressing for any car body: the blinking light bar (shared materials) and the Hebrew label on both doors.
 * @param {THREE.Object3D} chassis @param {{barX:number, barY:number, labelX:number, labelY:number, halfW:number}} at
 */
export function policeDressing(chassis, at) {
  const S = sharedParts();
  for (const [mat, z] of [[S.red, -0.3], [S.blue, 0.3]]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.5), /** @type {THREE.Material} */ (mat));
    s.position.set(at.barX, at.barY, /** @type {number} */ (z));
    chassis.add(s);
  }
  for (const side of [-1, 1]) {
    const lab = new THREE.Mesh(S.labelGeo, S.label);
    lab.position.set(at.labelX, at.labelY, side * (at.halfW + 0.02));
    lab.rotation.y = side > 0 ? 0 : Math.PI;
    chassis.add(lab);
  }
}

/** One blinking blue beacon (the riot motorcycle's), on the shared siren material. @param {THREE.Object3D} parent */
export function beacon(parent, x, y) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), /** @type {THREE.Material} */ (sharedParts().blue));
  m.position.set(x, y, 0);
  parent.add(m);
  return m;
}

/** @param {THREE.Group} root @param {number} r @param {number} ax @param {number} az */
function addWheels(root, r, ax, az) {
  const S = sharedParts();
  if (!S.wheelGeo.has(r)) S.wheelGeo.set(r, new THREE.CylinderGeometry(r, r, 0.24, 10).rotateX(Math.PI / 2));
  const geo = S.wheelGeo.get(r), wheels = [];
  for (const [x, z, front] of /** @type {[number, number, boolean][]} */ ([[ax, -az, true], [ax, az, true], [-ax, -az, false], [-ax, az, false]])) {
    const pivot = new THREE.Group();
    pivot.position.set(x, r, z);
    root.add(pivot);
    const wheel = new THREE.Mesh(geo, S.wheel);
    pivot.add(wheel);
    wheels.push({ pivot, wheel, front });
  }
  return wheels;
}

/**
 * @param {import('../../data/vehicles.js').VehicleSpec} spec @param {string} [color]
 */
export function buildCar(spec, color = spec.color) {
  const S = sharedParts();
  const L = spec.length, W = spec.width, r = spec.wheelRadius;
  const police = spec.model === 'police', van = spec.model === 'van';
  const glass = '#22303e', dark = '#1a1a1a', light = '#fffbe8';
  /** @type {Part[]} */
  const parts = van ? [
    { w: L, h: 1.5, d: W, x: 0, y: 1.15, z: 0, c: color },
    { w: 0.6, h: 0.5, d: W * 0.9, x: L / 2 - 0.25, y: 1.55, z: 0, c: glass },
    { w: L * 0.6, h: 0.35, d: W + 0.02, x: -0.5, y: 1.55, z: 0, c: glass },
    { w: L + 0.04, h: 0.12, d: W + 0.02, x: 0, y: 0.75, z: 0, c: '#c9a227' },
  ] : [
    { w: L, h: 0.55, d: W, x: 0, y: 0.62, z: 0, c: color },
    { w: 2.3, h: 0.55, d: 1.6, x: -0.2, y: 1.17, z: 0, c: glass, taper: 0.74 },
    { w: 1.3, h: 0.07, d: 1.38, x: -0.3, y: 1.47, z: 0, c: color },
  ];
  parts.push(
    { w: 0.16, h: 0.28, d: W * 0.98, x: L / 2 + 0.03, y: 0.48, z: 0, c: dark },
    { w: 0.16, h: 0.28, d: W * 0.98, x: -L / 2 - 0.03, y: 0.5, z: 0, c: dark },
    { w: 0.05, h: 0.12, d: 0.4, x: L / 2 + 0.06, y: van ? 0.95 : 0.8, z: -W * 0.33, c: light },
    { w: 0.05, h: 0.12, d: 0.4, x: L / 2 + 0.06, y: van ? 0.95 : 0.8, z: W * 0.33, c: light },
  );
  if (police) parts.push({ w: L * 0.9, h: 0.14, d: W + 0.02, x: 0, y: 0.68, z: 0, c: '#1d4fa0' });
  const roofY = van ? 1.9 : 1.5;
  if (police || van) parts.push({ w: 0.36, h: 0.08, d: 1.2, x: van ? 1.6 : -0.3, y: roofY + 0.04, z: 0, c: dark });

  const paint = new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true });
  const tail = new THREE.MeshLambertMaterial({ color: '#8a1010', emissive: '#300000' });
  const root = new THREE.Group(), chassis = new THREE.Group();
  root.add(chassis);
  const body = new THREE.Mesh(bake(parts), paint);
  body.castShadow = true;
  chassis.add(body);
  const tailGeo = new THREE.BoxGeometry(0.05, 0.15, 1.5);
  const tl = new THREE.Mesh(tailGeo, tail);
  tl.position.set(-L / 2 - 0.08, van ? 1.0 : 0.82, 0);
  chassis.add(tl);
  let siren = false;
  if (police || van) {
    siren = true;
    for (const [mat, z] of [[S.red, -0.3], [S.blue, 0.3]]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.5), /** @type {THREE.Material} */ (mat));
      s.position.set(van ? 1.6 : -0.3, roofY + 0.15, /** @type {number} */ (z));
      chassis.add(s);
    }
  }
  if (police) {
    for (const side of [-1, 1]) {
      const lab = new THREE.Mesh(S.labelGeo, S.label);
      lab.position.set(-0.1, 0.78, side * (W / 2 + 0.02));
      lab.rotation.y = side > 0 ? 0 : Math.PI;
      chassis.add(lab);
    }
  }
  const wheels = addWheels(root, r, L * 0.31, W / 2 - 0.08);
  return { root, chassis, wheels, mats: { paint, tail }, siren };
}

/** Riot-unit motorcycle with its rider. @param {import('../../data/vehicles.js').VehicleSpec} spec */
export function buildMoto(spec, color = spec.color) {
  const r = spec.wheelRadius;
  const paint = new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true });
  const tail = new THREE.MeshLambertMaterial({ color: '#8a1010', emissive: '#300000' });
  const root = new THREE.Group(), chassis = new THREE.Group();
  root.add(chassis);
  const body = new THREE.Mesh(bake([
    { w: 1.1, h: 0.35, d: 0.34, x: 0.05, y: 0.62, z: 0, c: color },
    { w: 0.5, h: 0.4, d: 0.5, x: 0.55, y: 0.85, z: 0, c: '#f4f6f8', rz: 0.4 },
    { w: 0.6, h: 0.1, d: 0.3, x: -0.35, y: 0.85, z: 0, c: '#111111' },
    { w: 0.06, h: 0.06, d: 0.7, x: 0.5, y: 1.05, z: 0, c: '#111111' },
    { w: 0.06, h: 0.1, d: 0.1, x: 0.82, y: 0.85, z: 0, c: '#fffbe8' },
  ]), paint);
  body.castShadow = true;
  chassis.add(body);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.18), tail);
  tl.position.set(-0.68, 0.82, 0);
  chassis.add(tl);
  const S = sharedParts();
  const blue = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), S.blue);
  blue.position.set(-0.55, 1.15, 0);
  chassis.add(blue);
  const rider = buildCharacter(NPC_LOOKS.riot);
  rider.root.position.set(-0.25, 0.8 - 0.87, 0);
  animateCharacter(rider, 0, 0, false, { sitting: true });
  chassis.add(rider.root);
  if (!S.wheelGeo.has('m' + r)) S.wheelGeo.set('m' + r, new THREE.CylinderGeometry(r, r, 0.1, 12).rotateX(Math.PI / 2));
  const geo = S.wheelGeo.get('m' + r);
  const wheels = [];
  for (const [x, front] of /** @type {[number, boolean][]} */ ([[0.72, true], [-0.72, false]])) {
    const pivot = new THREE.Group();
    pivot.position.set(x, r, 0);
    chassis.add(pivot);
    const wheel = new THREE.Mesh(geo, S.wheel);
    pivot.add(wheel);
    wheels.push({ pivot, wheel, front });
  }
  return { root, chassis, wheels, mats: { paint, tail }, siren: true };
}
