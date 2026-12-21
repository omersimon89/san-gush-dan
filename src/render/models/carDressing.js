// @ts-check
import * as THREE from 'three';
import { blobShadowTexture } from '../textures.js';
import { registerDusk } from '../dusk.js';
import { GRAPHICS } from '../../data/graphics.js';

/**
 * Shared car dressing: a soft contact shadow under every vehicle (grounds it even outside the sun's shadow box),
 * glowing headlights (brighter at dusk) and clearcoat paint.
 */

let shadowMat = null, headMat = null;
const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/** @param {THREE.Object3D} root @param {number} length @param {number} width */
export function addContactShadow(root, length, width) {
  shadowMat ??= new THREE.MeshBasicMaterial({ map: blobShadowTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false });
  const m = new THREE.Mesh(plane, shadowMat);
  m.scale.set(length * 1.25, 1, width * 1.6);
  m.position.y = 0.04;
  m.renderOrder = 1;
  m.name = 'contactShadow';
  root.add(m);
  return m;
}

/** Headlight lenses: warm white, always a little on, full at dusk (bloom). */
export function headlightMaterial() {
  headMat ??= registerDusk(new THREE.MeshLambertMaterial({ color: '#fffaf0', emissive: '#fff1d6' }), GRAPHICS.dusk.headlightsNoon, GRAPHICS.dusk.headlights);
  return headMat;
}

/** Clearcoat metallic paint. @param {string|THREE.Color} color */
export function paintMaterial(color) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, metalness: 0.45, clearcoat: 1, clearcoatRoughness: 0.07, envMapIntensity: GRAPHICS.env.car });
}

/** Two headlight lenses at the front (+X) of a chassis. */
export function addHeadlights(chassis, length, halfW, y) {
  const geo = new THREE.BoxGeometry(0.04, 0.12, 0.34);
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(geo, headlightMaterial());
    m.position.set(length / 2 + 0.005, y, s * halfW * 0.62);
    chassis.add(m);
  }
}
