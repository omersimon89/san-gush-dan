// @ts-check
import * as THREE from 'three';
import { instanceModel, local, mergeParts } from '../render/instancing.js';
import { registerDusk } from '../render/dusk.js';

/**
 * Street details as instanced meshes: traffic lights (pole, arm over the street, two signal heads that cycle
 * green → amber → red in two phases), bus-stop shelters (glass back, a roof, a bench, a timetable pole) and
 * bollards. Built facing +X like every prop; the signal lamps glow (and bloom), brighter at dusk.
 */

const CONFIG = { green: 9, amber: 2.2, lampOn: 3.2, lampOff: 0.04, poleH: 5.2 };

/**
 * @param {import('../render/Chunks.js').Chunks} chunks @param {any} layout @param {any} M
 * @param {(x:number, z:number) => number} ground decoration ground height (WorldBuilder.padY)
 * @returns {{update: (dt:number) => void}}
 */
export function buildStreetDetailModels(chunks, layout, M, ground) {
  const pr = layout.props;
  const inst = (parts, list, layer = 'near') => { const m = mergeParts(parts); chunks.each(list, (it) => it, layer, (g, batch) => instanceModel(g, m, batch)); }
  const grounded = (list) => (list ?? []).map((it) => ({ ...it, y: ground(it.x, it.z) }));
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const lamp = (color) => new THREE.MeshLambertMaterial({ color: '#202020', emissive: color, emissiveIntensity: CONFIG.lampOff });
  // Phase A: the arm heads (north–south traffic). Phase B: the pole heads (east–west traffic).
  const L = { aR: lamp('#ff2a1a'), aY: lamp('#ffb020'), aG: lamp('#20ff6a'), bR: lamp('#ff2a1a'), bY: lamp('#ffb020'), bG: lamp('#20ff6a') };
  const head = box(0.32, 0.95, 0.3), bulb = new THREE.CylinderGeometry(0.1, 0.1, 0.06, 10);
  const H = CONFIG.poleH;
  const lightParts = (arm) => [
    { geo: new THREE.CylinderGeometry(0.09, 0.12, H, 8), mat: M.darkMetal, local: local(0, H / 2, 0) },
    { geo: new THREE.CylinderGeometry(0.06, 0.06, arm, 6), mat: M.darkMetal, local: local(arm / 2, H - 0.25, 0, 0, 0, Math.PI / 2) },
    { geo: head, mat: M.black, local: local(arm - 0.25, H - 0.85, 0) },
    { geo: bulb, mat: L.aR, local: local(arm - 0.25, H - 0.55, 0.16, Math.PI / 2), cast: false },
    { geo: bulb, mat: L.aY, local: local(arm - 0.25, H - 0.85, 0.16, Math.PI / 2), cast: false },
    { geo: bulb, mat: L.aG, local: local(arm - 0.25, H - 1.15, 0.16, Math.PI / 2), cast: false },
    { geo: head, mat: M.black, local: local(-0.25, 3.0, 0) },
    { geo: bulb, mat: L.bR, local: local(-0.41, 3.3, 0, 0, 0, Math.PI / 2), cast: false },
    { geo: bulb, mat: L.bY, local: local(-0.41, 3.0, 0, 0, 0, Math.PI / 2), cast: false },
    { geo: bulb, mat: L.bG, local: local(-0.41, 2.7, 0, 0, 0, Math.PI / 2), cast: false },
    { geo: box(0.36, 0.5, 0.05), mat: M.yellow, local: local(0.1, 1.2, 0.12), cast: false }, // pedestrian button box
  ];
  const lights = grounded(pr.trafficLights);
  for (const arm of [...new Set(lights.map((l) => l.arm))]) inst(lightParts(arm), lights.filter((l) => l.arm === arm));

  // Bus stop: back wall of glass, roof, bench, a pole with the route plate.
  const shelterGlass = new THREE.MeshStandardMaterial({ color: '#a8c8d8', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.45 });
  const roof = new THREE.MeshLambertMaterial({ color: '#e9ecef' });
  const ad = registerDusk(new THREE.MeshLambertMaterial({ color: '#f3f3f3', emissive: '#fff3d6' }), 0.1, 1.2);
  inst([
    { geo: box(0.08, 2.3, 3.8), mat: shelterGlass, local: local(-0.6, 1.25, 0), cast: false },
    { geo: box(1.6, 0.1, 4.1), mat: roof, local: local(0.1, 2.5, 0) },
    { geo: box(0.08, 2.5, 0.08), mat: M.darkMetal, local: local(-0.6, 1.25, 1.9) },
    { geo: box(0.08, 2.5, 0.08), mat: M.darkMetal, local: local(-0.6, 1.25, -1.9) },
    { geo: box(0.12, 1.7, 1.1), mat: ad, local: local(-0.55, 1.25, 1.35), cast: false },   // lit ad panel
    { geo: box(0.45, 0.06, 2.2), mat: M.metal, local: local(-0.3, 0.5, -0.4) },              // bench
    { geo: new THREE.CylinderGeometry(0.05, 0.05, 2.9, 6), mat: M.metal, local: local(0.75, 1.45, 2.3) },
    { geo: box(0.05, 0.6, 0.5), mat: M.yellow, local: local(0.75, 2.6, 2.3), cast: false },  // route plate
  ], grounded(pr.busStops));
  inst([
    { geo: new THREE.CylinderGeometry(0.09, 0.1, 0.85, 8), mat: M.darkMetal, local: local(0, 0.43, 0) },
    { geo: new THREE.CylinderGeometry(0.1, 0.1, 0.08, 8), mat: M.white, local: local(0, 0.7, 0), cast: false },
  ], grounded(pr.bollards));

  // Two-phase signal cycle.
  let t = 0;
  const set = (m, on) => { m.emissiveIntensity = on ? CONFIG.lampOn : CONFIG.lampOff; };
  const cycle = CONFIG.green + CONFIG.amber;
  return {
    update(dt) {
      t = (t + dt) % (cycle * 2);
      const aGo = t < cycle, inPhase = aGo ? t : t - cycle, amber = inPhase > CONFIG.green;
      set(L.aG, aGo && !amber); set(L.aY, aGo && amber); set(L.aR, !aGo);
      set(L.bG, !aGo && !amber); set(L.bY, !aGo && amber); set(L.bR, aGo);
    },
  };
}
