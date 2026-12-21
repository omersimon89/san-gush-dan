// @ts-check
import * as THREE from 'three';
import { textTexture, materials } from '../render/materials.js';
import { boxMesh } from '../render/boxMerge.js';
import { instanceModel } from '../render/instancing.js';
import { propParts } from '../render/models/props.js';
import { buildFurniture } from '../render/models/furnitureModels.js';
import { INTERIOR, INTERIOR_STYLES } from '../data/interiors.js';
import { HE } from '../ui/strings.he.js';
import { buildDecor } from './interiorDecorModels.js';

/**
 * Meshes for one interior (floors, walls, shops with Hebrew signs, gallery, escalators, furniture, ceiling lights)
 * and the doors on the real buildings outside. Interiors cast no shadows: the sun doesn't reach inside.
 */
const lam = (o) => new THREE.MeshLambertMaterial(o);
const NO_SHADOW = { cast: false, receive: false };
/** Drawn as see-through glass (the gallery railing, the escalator balustrades). */
const GLASS = new Set(['rail', 'escalatorSide']);
const TAG_COLOR = { shop: 'wall', gallery: 'wall', wall: 'wall', escalatorSide: '#9aa3ab', rail: '#bfe3f2', fountain: '#d9d9d9',
  table: '#ffffff', kiosk: 'accent', planter: '#8a6a4a', desk: 'accent', bench: '#7a5a3a', shelf: '#6b4a32', counter: '#3b2a1e',
  partition: 'wall', checkin: 'accent', belt: '#3a3f45', scanner: '#c9ced3', xray: '#6c757d', carousel: '#2b2d31' };
/** Colliders only: their models are drawn instead (safehouse furniture; the decor's displays, carts and queue ropes). */
const NO_DRAW = new Set(['furniture', 'decor', 'cart', 'rope']);

/** @param {THREE.Object3D} parent @param {import('./layout/interiors.js').InteriorLayout} L */
export function buildInteriorModel(parent, L) {
  const S = INTERIOR_STYLES[L.spec.style], M = materials();
  const g = new THREE.Group();
  g.name = `interior:${L.key}`;
  const { rect, h: H } = L;
  const w = rect.maxX - rect.minX, d = rect.maxZ - rect.minZ;

  // Floor and ceiling.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lam({ color: S.floor }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(L.cx, 0.01, (rect.minZ + rect.maxZ) / 2);
  g.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: '#e4dfd3', side: THREE.DoubleSide }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(L.cx, H, (rect.minZ + rect.maxZ) / 2);
  g.add(ceil);

  // Every solid as merged boxes, one mesh per color.
  /** @type {Map<string, any[]>} */ const byColor = new Map();
  for (const s of L.solids) {
    if (GLASS.has(s.tag) || NO_DRAW.has(s.tag)) continue; // glass is drawn below, furniture as models
    const key = TAG_COLOR[s.tag] ?? '#cccccc', col = key === 'wall' ? S.wall : key === 'accent' ? S.accent : key;
    const top = s.tag === 'wall' || s.tag === 'partition' ? H : s.height;
    if (!byColor.has(col)) byColor.set(col, []);
    byColor.get(col)?.push({ minX: s.minX, maxX: s.maxX, minY: s.y0 ?? 0, maxY: top, minZ: s.minZ, maxZ: s.maxZ });
  }
  for (const [col, boxes] of byColor) { const m = boxMesh(boxes, lam({ color: col }), { uSize: 4, vSize: 4 }, NO_SHADOW); if (m) g.add(m); }
  const rails = L.solids.filter((s) => GLASS.has(s.tag)).map((s) => ({ minX: s.minX, maxX: s.maxX, minY: s.y0 ?? 0, maxY: s.height, minZ: s.minZ, maxZ: s.maxZ }));
  const glass = boxMesh(rails, lam({ color: '#bfe3f2', transparent: true, opacity: 0.45 }), { uSize: 4, vSize: 4 }, NO_SHADOW);
  if (glass) g.add(glass);
  // A stripe of accent color under the gallery edge.
  if (L.gallery) {
    const edge = boxMesh([{ minX: rect.minX, maxX: rect.maxX, minY: L.gallery.y - 0.5, maxY: L.gallery.y, minZ: L.gallery.maxZ - 0.1, maxZ: L.gallery.maxZ + 0.05 }], lam({ color: S.accent }), {}, NO_SHADOW);
    if (edge) g.add(edge);
  }

  // Escalator steps: dark treads with a bright edge.
  const steps = boxMesh(L.steps.map((s) => ({ minX: s.minX, maxX: s.maxX, minY: s.y - 0.32, maxY: s.y, minZ: s.minZ, maxZ: s.maxZ })), lam({ color: '#4a4f55' }), {}, NO_SHADOW);
  if (steps) g.add(steps);

  // Shopfronts: a glass window, a lit sign above it.
  const names = HE.interiors.signs[L.spec.style];
  for (const sh of L.shops) {
    if (sh.gate) continue; // the terminal's boarding gate: drawn by the decor
    const store = L.spec.stores?.find((s) => s.shop === sh.i); // counters you can buy at get their own sign
    shopfront(g, sh, store ? HE.shops.signs[store.kind] : names[sh.i % names.length], S, L.spec.style === 'cafe');
  }

  // Ceiling light panels.
  const panel = new THREE.PlaneGeometry(2.4, 2.4), lightMat = new THREE.MeshBasicMaterial({ color: '#fffbe8' });
  const lights = new THREE.InstancedMesh(panel, lightMat, L.lights.length);
  const m4 = new THREE.Matrix4(), rot = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  L.lights.forEach((p, i) => { m4.makeTranslation(p.x, H - 0.02, p.z).multiply(rot); lights.setMatrixAt(i, m4); });
  g.add(lights);

  // Furniture from the street props.
  const P = propParts(M);
  for (const m of [
    ...instanceModel(g, P.bench, L.benches),
    ...instanceModel(g, P.chair, L.chairs),
    ...instanceModel(g, P.table, L.tables),
    ...instanceModel(g, P.tree, L.plants.map((p) => ({ ...p, y: 1.0, s: 0.45 }))),
  ]) m.castShadow = false;
  if (L.spec.centerpiece === 'fountain' && L.center) fountain(g, L.center.x, L.center.z);
  for (const f of /** @type {any} */ (L).furniture ?? []) {
    const m = buildFurniture(f.type, f.color);
    m.position.set(f.x, 0, f.z); m.rotation.y = -f.a;
    g.add(m);
  }
  if (L.spec.centerpiece === 'terminal' && L.center) {
    const sign = plane(textTexture({ w: 1024, h: 160, bg: S.accent, fg: '#ffffff', lines: [{ text: HE.interiors.departures, size: 80, y: 0.55 }] }), 12, 1.9);
    sign.position.set(L.center.x, 5.2, L.center.z - 8); g.add(sign);
  }
  if (L.spec.centerpiece === 'foodCourt' && L.center) {
    const sign = plane(textTexture({ w: 1024, h: 160, bg: S.accent, fg: '#ffffff', lines: [{ text: HE.interiors.foodCourt, size: 90, y: 0.55 }] }), 10, 1.6);
    sign.position.set(L.center.x, 3.6, L.center.z - 6); g.add(sign);
  }
  // Displays, counters, carts, banners, light strips (and the terminal's boards, ropes and baggage belt).
  g.userData.tick = buildDecor(g, L, S);
  parent.add(g);
  return g;
}

/** @param {THREE.Object3D} g @param {import('./layout/interiors.js').Shopfront} sh */
function shopfront(g, sh, name, S, cafe) {
  const fw = Math.max(2, sh.w - 0.6), dx = Math.cos(sh.angle) * 0.03, dz = Math.sin(sh.angle) * 0.03;
  const turn = Math.PI / 2 - sh.angle;
  if (!cafe) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(fw, INTERIOR.shopFrontH - 0.4), lam({ color: '#9fd3e6', emissive: '#29434d' }));
    win.position.set(sh.x + dx, sh.y0 + (INTERIOR.shopFrontH - 0.4) / 2, sh.z + dz); win.rotation.y = turn; g.add(win);
  }
  const col = S.shop[sh.i % S.shop.length];
  const sign = plane(textTexture({ w: 1024, h: 192, bg: col, fg: '#ffffff', lines: [{ text: name, size: 110, y: 0.55 }] }), cafe ? 5 : fw, cafe ? 1.1 : 0.9);
  sign.position.set(sh.x + dx * 2, sh.y0 + (cafe ? 0.7 : INTERIOR.shopFrontH + 0.25), sh.z + dz * 2); sign.rotation.y = turn;
  g.add(sign);
}

/** A sign plane that ignores lighting a little (emissive), so it reads indoors. */
function plane(tex, w, h) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), lam({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.35 }));
}

function fountain(g, x, z) {
  const water = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.1, 20), lam({ color: '#4fb3d9', emissive: '#12485c' }));
  water.position.set(x, 0.86, z); g.add(water);
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, 2.6, 8), lam({ color: '#bfe9f7', transparent: true, opacity: 0.7 }));
  jet.position.set(x, 2.1, z); g.add(jet);
}

/**
 * A door on a real building's facade: a dark doorway with a frame and a "כניסה" sign over it.
 * @param {THREE.Object3D} parent @param {{x:number, z:number, out:number}} door @param {number} y ground height
 */
export function buildDoorModel(parent, door, y = 0) {
  const g = new THREE.Group();
  const ox = Math.cos(door.out) * 0.06, oz = Math.sin(door.out) * 0.06;
  g.position.set(door.x + ox, y, door.z + oz);
  g.rotation.y = Math.PI / 2 - door.out;
  const opening = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.8), lam({ color: '#20303a', emissive: '#1b2a33' }));
  opening.position.y = 1.4; g.add(opening);
  const frame = lam({ color: '#c9ced3' });
  for (const sx of [-1.3, 1.3]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 0.2), frame); p.position.set(sx, 1.5, 0); g.add(p); }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.2, 0.2), frame); lintel.position.y = 3; g.add(lintel);
  const sign = plane(textTexture({ w: 512, h: 128, bg: '#1b1b1b', fg: '#ffd23f', lines: [{ text: HE.interiors.doorSign, size: 80, y: 0.55 }] }), 1.8, 0.45);
  sign.position.set(0, 3.45, 0.02); g.add(sign);
  parent.add(g);
  return g;
}
