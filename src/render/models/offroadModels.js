// @ts-check
import * as THREE from 'three';
import { bake } from './carModels.js';

/**
 * The RZR dune buggy (orange, roll cage, fat tires) and the flood kayak (yellow, with a paddle).
 * Same shape as the other vehicle models: { root, chassis, wheels[], mats{paint, tail} }. Faces +X.
 */

const lam = (o) => new THREE.MeshLambertMaterial(o);

/** @param {import('../../data/vehicles.js').VehicleSpec} spec */
export function buildRzr(spec, color = spec.color) {
  const L = spec.length, W = spec.width, r = spec.wheelRadius;
  const cage = '#1b1b1b', seat = '#3a3a3a';
  const paint = lam({ color: '#ffffff', vertexColors: true });
  const tail = lam({ color: '#8a1010', emissive: '#300000' });
  const root = new THREE.Group(), chassis = new THREE.Group();
  root.add(chassis);
  const parts = [
    { w: L * 0.95, h: 0.32, d: W * 0.78, x: 0, y: 0.62, z: 0, c: '#2b2b2b' },          // floor pan
    { w: 0.95, h: 0.42, d: W * 0.82, x: L / 2 - 0.5, y: 0.86, z: 0, c: color, taper: 0.8 }, // hood
    { w: 0.8, h: 0.5, d: W * 0.82, x: -L / 2 + 0.42, y: 0.9, z: 0, c: color },          // rear bed
    { w: 0.5, h: 0.1, d: W * 0.95, x: L / 2 - 0.15, y: 0.5, z: 0, c: cage },             // bumper
    { w: 0.45, h: 0.55, d: 0.5, x: -0.2, y: 1.0, z: -0.38, c: seat },
    { w: 0.45, h: 0.55, d: 0.5, x: -0.2, y: 1.0, z: 0.38, c: seat },
    { w: 0.05, h: 0.12, d: 0.3, x: L / 2 + 0.02, y: 0.95, z: -0.45, c: '#fffbe8' },
    { w: 0.05, h: 0.12, d: 0.3, x: L / 2 + 0.02, y: 0.95, z: 0.45, c: '#fffbe8' },
  ];
  // Roll cage: four uprights and the roof hoops.
  for (const x of [0.45, -0.75]) for (const z of [-0.7, 0.7]) parts.push({ w: 0.07, h: 1.05, d: 0.07, x, y: 1.55, z, c: cage });
  for (const x of [0.45, -0.75]) parts.push({ w: 0.07, h: 0.07, d: 1.47, x, y: 2.05, z: 0, c: cage });
  for (const z of [-0.7, 0.7]) parts.push({ w: 1.27, h: 0.07, d: 0.07, x: -0.15, y: 2.05, z, c: cage });
  parts.push({ w: 1.1, h: 0.05, d: 1.35, x: -0.15, y: 2.1, z: 0, c: '#d9cfae' });     // sun roof, of course
  const body = new THREE.Mesh(bake(parts), paint);
  body.castShadow = true;
  chassis.add(body);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 1.1), tail);
  tl.position.set(-L / 2 - 0.02, 0.95, 0);
  chassis.add(tl);
  const tire = lam({ color: '#141414' }), rim = lam({ color: '#c9c9c9' });
  const geo = new THREE.CylinderGeometry(r, r, 0.36, 12).rotateX(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(r * 0.45, r * 0.45, 0.38, 8).rotateX(Math.PI / 2);
  const wheels = [];
  for (const [x, z, front] of /** @type {[number, number, boolean][]} */ ([[L * 0.34, -W / 2, true], [L * 0.34, W / 2, true], [-L * 0.34, -W / 2, false], [-L * 0.34, W / 2, false]])) {
    const pivot = new THREE.Group();
    pivot.position.set(x, r, z);
    root.add(pivot);
    const wheel = new THREE.Mesh(geo, tire);
    wheel.add(new THREE.Mesh(hub, rim));
    wheel.castShadow = true;
    pivot.add(wheel);
    wheels.push({ pivot, wheel, front });
  }
  return { root, chassis, wheels, mats: { paint, tail } };
}

/** @param {import('../../data/vehicles.js').VehicleSpec} spec */
/** A jet-ski: hull, seat, handlebars, a stripe. Same shape of result as the kayak (no wheels). */
export function buildJetski(spec, color = spec.color) {
  const L = spec.length, W = spec.width;
  const paint = lam({ color: '#ffffff', vertexColors: true });
  const tail = lam({ color: '#555555', emissive: '#000000' });
  const root = new THREE.Group(), chassis = new THREE.Group();
  root.add(chassis);
  const parts = [
    { w: L * 0.7, h: 0.42, d: W, x: -0.1, y: 0.22, z: 0, c: '#f1f1f1' },                     // hull
    { w: L * 0.3, h: 0.34, d: W * 0.7, x: L * 0.42, y: 0.24, z: 0, c: '#f1f1f1', taper: 0.4 },// bow
    { w: L * 0.62, h: 0.08, d: W * 1.02, x: -0.05, y: 0.4, z: 0, c: color },                  // stripe
    { w: 1.1, h: 0.2, d: 0.5, x: -0.25, y: 0.56, z: 0, c: '#1b1b1b' },                         // seat
    { w: 0.35, h: 0.3, d: 0.6, x: 0.45, y: 0.6, z: 0, c: color },                              // console
    { w: 0.06, h: 0.06, d: 0.9, x: 0.5, y: 0.82, z: 0, c: '#2b2b2b' },                         // handlebars
  ];
  const body = new THREE.Mesh(bake(parts), paint);
  body.castShadow = true;
  chassis.add(body);
  return { root, chassis, wheels: [], mats: { paint, tail } };
}

export function buildKayak(spec, color = spec.color) {
  const L = spec.length, W = spec.width;
  const paint = lam({ color: '#ffffff', vertexColors: true });
  const tail = lam({ color: '#555555', emissive: '#000000' }); // kayaks have no brake lights; Vehicle still sets this
  const root = new THREE.Group(), chassis = new THREE.Group();
  root.add(chassis);
  const parts = [
    { w: L * 0.62, h: 0.32, d: W, x: 0, y: 0.16, z: 0, c: color },
    { w: L * 0.22, h: 0.26, d: W * 0.6, x: L * 0.4, y: 0.17, z: 0, c: color, taper: 0.5 },
    { w: L * 0.22, h: 0.26, d: W * 0.6, x: -L * 0.4, y: 0.17, z: 0, c: color, taper: 0.5 },
    { w: 0.9, h: 0.06, d: W * 0.6, x: -0.1, y: 0.33, z: 0, c: '#1b1b1b' },              // cockpit rim
    { w: 0.05, h: 0.05, d: 2.2, x: 0.25, y: 0.62, z: 0, c: '#2b2b2b' },                 // paddle shaft
    { w: 0.35, h: 0.03, d: 0.18, x: 0.25, y: 0.62, z: -1.15, c: '#e63946' },
    { w: 0.35, h: 0.03, d: 0.18, x: 0.25, y: 0.62, z: 1.15, c: '#e63946' },
  ];
  const body = new THREE.Mesh(bake(parts), paint);
  body.castShadow = true;
  chassis.add(body);
  return { root, chassis, wheels: [], mats: { paint, tail } };
}
