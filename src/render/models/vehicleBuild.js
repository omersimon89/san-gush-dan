// @ts-check
import * as THREE from 'three';
import { designGeometry, tint } from './vehicleKit.js';
import { DESIGNS, LIVERY } from '../../data/vehicleDesigns.js';
import { paintMaterial, headlightMaterial } from './carDressing.js';
import { plateTexture } from './mazda3Model.js';
import { policeDressing } from './carModels.js';
import { canvasTexture, HEBREW_FONT } from '../materials.js';
import { GRAPHICS } from '../../data/graphics.js';
import { HE } from '../../ui/strings.he.js';

/**
 * A drivable vehicle from its design (spec.design): the shared geometry with this car's own clearcoat paint and
 * brake-light material, four wheels on pivots, and its livery (police stripes + light bar, the taxi's roof sign,
 * the bus's route display, the delivery van's decal, the Mazda's primer door).
 * Same shape as every builder: { root, chassis, wheels[{pivot, wheel, front}], mats{paint, tail}, siren }.
 */

let S = null;
function shared() {
  S ??= {
    glass: new THREE.MeshPhysicalMaterial({ color: '#1a232d', roughness: 0.06, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: GRAPHICS.env.car * 1.3 }),
    trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 }),
    wheel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.3 }),
    plate: new THREE.MeshLambertMaterial({ map: plateTexture() }),
    stripe: new THREE.MeshLambertMaterial({ color: LIVERY.police.stripe }),
    stripe2: new THREE.MeshLambertMaterial({ color: LIVERY.police.stripe2 }),
    primer: new THREE.MeshLambertMaterial({ color: '#6c6e70' }),
    taxi: new THREE.MeshLambertMaterial({ map: textTexture(HE.world.taxiSign, '#f5cc16', '#111111', 256, 80) }),
    route: new THREE.MeshBasicMaterial({ map: textTexture(HE.world.busRoute, '#111111', '#ffb000', 512, 80), toneMapped: false }),
    decal: new THREE.MeshLambertMaterial({ map: textTexture(HE.world.vanDecal, '#ffffff', '#1d4fa0', 512, 112), transparent: true }),
  };
  return S;
}

/** A Hebrew text plate. */
function textTexture(text, bg, fg, w, h) {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.font = `800 ${Math.round(h * 0.55)}px ${HEBREW_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    g.fillText(text, w / 2, h / 2 + 2);
  });
}

/** @param {import('../../data/vehicles.js').VehicleSpec & {design:string, livery?:string}} spec @param {string} [color] */
export function buildVehicle(spec, color = spec.color) {
  const D = DESIGNS[spec.design], G = designGeometry(spec.design), M = shared();
  const root = new THREE.Group(), chassis = new THREE.Group();
  root.add(chassis);
  const paint = paintMaterial(color);
  const tail = new THREE.MeshLambertMaterial({ color: '#8a1010', emissive: '#300000' });
  const add = (geo, mat, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = shadow; chassis.add(m); return m; };
  add(G.paint, paint); add(G.glass, M.glass); add(G.trim, M.trim, false);
  add(G.head, headlightMaterial(), false); add(G.tail, tail, false); add(G.plates, M.plate, false);
  const wheels = G.axles.flatMap((/** @type {any} */ a, /** @type {number} */ i) => [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(a.x, D.wr, s * (D.W / 2 - (D.kind === 'bus' ? 0.2 : 0.14)));
    root.add(pivot);
    const wheel = new THREE.Mesh(G.wheel, M.wheel);
    wheel.castShadow = true;
    pivot.add(wheel);
    return { pivot, wheel, front: i === 0 };
  }));
  const L = spec.livery, W2 = D.W / 2;
  let siren = false;
  if (L === 'police' || L === 'policeVan') {
    siren = true;
    const y = D.kind === 'car' ? D.belt - 0.17 : D.belt - 0.1;
    for (const s of [-1, 1]) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(D.L * 0.86, 0.1, 0.01), M.stripe);
      st.position.set(0, y, s * (W2 + 0.006)); chassis.add(st);
      if (L === 'police') { const s2 = new THREE.Mesh(new THREE.BoxGeometry(D.L * 0.86, 0.03, 0.01), M.stripe2); s2.position.set(0, y - 0.075, s * (W2 + 0.006)); chassis.add(s2); }
    }
    policeDressing(chassis, { barX: D.kind === 'car' ? (D.rf + D.rr) / 2 : D.rf - 0.5, barY: D.H + 0.1, labelX: D.axle - 0.1, labelY: y + 0.16, halfW: W2 + 0.004 });
  }
  if (L === 'taxi') {
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.62), M.taxi);
    sign.position.set((D.rf + D.rr) / 2, D.H + 0.13, 0); sign.rotation.y = Math.PI / 2;
    chassis.add(sign);
  }
  if (L === 'bus') {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.3), M.route);
    r.position.set(D.L / 2 + 0.035, D.H - 0.2, 0); r.rotation.y = Math.PI / 2;
    chassis.add(r);
  }
  if (L === 'delivery') for (const s of [-1, 1]) {
    const d = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.57), M.decal);
    d.position.set(-0.75, 1.55, s * (W2 + 0.01)); d.rotation.y = s > 0 ? 0 : Math.PI;
    chassis.add(d);
  }
  if (spec.design === 'mazda') {
    // The running gag: the rear-left door came from the junkyard, in primer gray.
    const bx = D.rf - (D.rf - D.rr) * 0.5, door = new THREE.Mesh(new THREE.BoxGeometry(bx - D.rr - 0.06, D.belt - D.gc - 0.32, 0.012), M.primer);
    door.position.set((bx + D.rr) / 2 - 0.02, (D.belt + D.gc) / 2 + 0.08, -(W2 + 0.005));
    chassis.add(door);
  }
  return { root, chassis, wheels, mats: { paint, tail }, siren };
}

const PARKED = new Map();
/**
 * Parts for parked cars drawn with instanceModel: the paint (tinted per car by instance color) and everything else baked
 * into one vertex-colored mesh (glass, trim, lights, plates, wheels). @param {string} id
 */
export function parkedParts(id) {
  if (PARKED.has(id)) return PARKED.get(id);
  const D = DESIGNS[id], G = designGeometry(id);
  const wheels = [];
  for (const a of G.axles) for (const s of [-1, 1]) wheels.push(G.wheel.clone().translate(a.x, D.wr, s * (D.W / 2 - 0.14)));
  const rest = [tint(G.glass.clone(), '#1a232d'), G.trim.clone(), tint(G.head.clone(), '#f3efe2'), tint(G.tail.clone(), '#8a1010'), tint(G.plates.clone(), '#f5cc16'), ...wheels];
  const geo = { paint: G.paint, rest: mergeAll(rest) };
  PARKED.set(id, geo);
  return geo;
}
/** @param {THREE.BufferGeometry[]} list */
function mergeAll(list) {
  const pos = [], nor = [], col = [];
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    if (g.attributes.color) col.push(...g.attributes.color.array);
    else for (let i = 0; i < g.attributes.position.count; i++) col.push(1, 1, 1);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
