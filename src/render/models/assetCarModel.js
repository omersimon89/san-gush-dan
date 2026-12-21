// @ts-check
import * as THREE from 'three';
import { ASSETS } from '../assets.js';
import { CAR_ASSETS } from '../../data/assets.js';
import { policeDressing } from './carModels.js';
import { plateTexture } from './mazda3Model.js';
import { paintMaterial, addHeadlights } from './carDressing.js';

/**
 * Cars from the imported model pack, in the same shape as the procedural builders:
 * { root, chassis, wheels[{pivot, wheel, front}], mats{paint, tail}, siren }. Faces +X, origin on the ground.
 * The model is scaled to the spec's length, so physics sizes stay the source of truth.
 */

const turn = new Map();
let plateMat = null;

/**
 * @param {import('../../data/vehicles.js').VehicleSpec} spec @param {string} [color]
 * @returns {ReturnType<typeof build> | null} null when this spec has no imported model (or it didn't load)
 */
export function buildAssetCar(spec, color = spec.color) {
  const entry = CAR_ASSETS[spec.model];
  if (!entry) return null;
  const models = entry.models.filter((m) => ASSETS.cars.has(m));
  if (!models.length) return null;
  const i = turn.get(spec.model) ?? 0;
  turn.set(spec.model, i + 1);
  const name = models[i % models.length];
  return build(spec, name, entry.paint?.[name] ?? color);
}

/** @param {import('../../data/vehicles.js').VehicleSpec} spec @param {string} name @param {string} color */
function build(spec, name, color) {
  const tpl = /** @type {THREE.Object3D} */ (ASSETS.cars.get(name));
  const box = new THREE.Box3().setFromObject(tpl);
  const len = box.max.x - box.min.x;
  const k = spec.length / len;
  const halfW = (box.max.z - box.min.z) / 2 * k, top = box.max.y * k;
  // root → chassis (leans with roll / pitch, real scale) → body (the model, scaled to the spec's length).
  const root = new THREE.Group(), chassis = new THREE.Group(), body = new THREE.Group();
  body.scale.setScalar(k);
  root.add(chassis);
  chassis.add(body);
  const paint = paintMaterial(color);
  const tail = new THREE.MeshLambertMaterial({ color: '#8a1010', emissive: '#300000' });
  /** @type {{pivot: THREE.Object3D, wheel: THREE.Object3D, front: boolean}[]} */
  const wheels = [];
  /** @type {THREE.Mesh[]} */
  const meshes = [];
  tpl.traverse((o) => { if (/** @type {THREE.Mesh} */ (o).isMesh) meshes.push(/** @type {THREE.Mesh} */ (o)); });
  for (const mesh of meshes) {
    if (mesh.name.startsWith('wheel')) {
      const pivot = new THREE.Group();
      pivot.position.copy(mesh.position).multiplyScalar(k);
      pivot.scale.setScalar(k);
      const wheel = new THREE.Mesh(mesh.geometry, mesh.material);
      wheel.castShadow = true;
      pivot.add(wheel);
      root.add(pivot);
      wheels.push({ pivot, wheel, front: mesh.name !== 'wheelBack' });
      continue;
    }
    if (mesh.name !== 'paint') tuneBody(/** @type {any} */ (mesh.material));
    const part = new THREE.Mesh(mesh.geometry, mesh.name === 'paint' ? paint : mesh.material);
    part.castShadow = true;
    body.add(part);
  }
  // Brake lights: a thin strip over the model's own tail lights, so they glow when braking.
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, halfW * 1.3), tail);
  tl.position.set(-spec.length / 2 + 0.01, top * 0.6, 0);
  chassis.add(tl);
  addHeadlights(chassis, spec.length, halfW, top * 0.5);
  let siren = false;
  if (spec.model === 'police') {
    siren = true;
    policeDressing(chassis, { barX: -0.2, barY: top + 0.08, labelX: -0.1, labelY: top * 0.55, halfW });
  }
  if (spec.model === 'mazda3') mazdaDetails(chassis, spec.length, halfW, top);
  return { root, chassis, wheels, mats: { paint, tail }, siren };
}

/** The Mazda's gags on the imported body: a primer-gray rear-left door and yellow Israeli plates. */
function mazdaDetails(g, L, halfW, top) {
  plateMat ??= new THREE.MeshLambertMaterial({ map: plateTexture() });
  const primer = new THREE.MeshLambertMaterial({ color: '#6c6e70' });
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, top * 0.3, 0.02), primer);
  door.position.set(-0.55, top * 0.45, -(halfW + 0.004));
  g.add(door);
  for (const s of [1, -1]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.5), plateMat);
    plate.position.set(s * (L / 2 + 0.01), top * 0.35, 0);
    if (s < 0) plate.rotation.y = Math.PI;
    g.add(plate);
  }
}

/** The pack's baked body (glass, trim, lights in vertex colors): a little gloss so the dark tinted windows reflect the sky. */
function tuneBody(mat) {
  if (!mat?.isMeshStandardMaterial || mat.userData.tuned) return;
  mat.roughness = 0.42; mat.metalness = 0.25; mat.envMapIntensity = 0.8;
  mat.userData.tuned = true;
}