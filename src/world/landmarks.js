// @ts-check
import * as THREE from 'three';
import { canvasTexture, textTexture, setBoxWorldUV, HEBREW_FONT } from '../render/materials.js';
import { LAYOUT } from './mapLayout.js';
import { HE } from '../ui/strings.he.js';

/** One-off set pieces: the TAMA 38 site, Dizengoff Square fountain, kiosks, café front, signs. */

/**
 * @param {THREE.Object3D} root @param {any} layout @param {any} M
 * @param {import('../render/Chunks.js').Chunks} chunks
 */
export function buildLandmarks(root, layout, M, chunks) {
  /** @type {((dt:number) => void)[]} */
  const animated = [];
  const far = (x, z) => chunks.get(x, z, 'far'), near = (x, z) => chunks.get(x, z, 'near');
  const c = layout.construction;
  if (c) buildConstructionSite(far(c.minX, c.minZ), c, M);
  if (layout.fountain) animated.push(buildFountain(far(layout.fountain.x, layout.fountain.z), layout.fountain, M));
  for (const k of layout.kiosks) buildKiosk(far(k.x, k.z), k, M);
  buildStreetSigns(near, layout.props.signs, M);
  buildRoadClosedSigns(near, layout.props.roadClosedSigns, M);
  const cafe = layout.buildings.find((b) => b.cafe);
  if (cafe) buildCafeFront(far(cafe.minX, cafe.minZ), cafe, M);
  return { update: (/** @type {number} */ dt) => animated.forEach((fn) => fn(dt)) };
}

/** @param {THREE.BufferGeometry} geo @param {THREE.Material | THREE.Material[]} mat @param {THREE.Object3D} parent */
function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const lam = (opts) => new THREE.MeshLambertMaterial(opts);
/** Box materials with a texture on the +X and/or -X faces only. */
const facesX = (front, back, rest) => [front, back, rest, rest, rest, rest];
const facesZ = (front, back, rest) => [rest, rest, rest, rest, front, back];

function buildConstructionSite(root, c, M) {
  const y0 = LAYOUT.curbH;
  const banner = canvasTexture(512, 176, (g, w, h) => {
    g.fillStyle = '#2e6b3a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f3f3ea'; g.fillRect(0, 10, w, 8); g.fillRect(0, h - 18, w, 8);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    g.font = `700 46px ${HEBREW_FONT}`; g.fillText(HE.world.tamaBanner, w / 2, h / 2);
  }, { repeat: true });
  const fenceMat = lam({ map: banner });
  for (const f of c.fences) {
    const len = Math.hypot(f.x2 - f.x1, f.z2 - f.z1), alongX = f.z1 === f.z2;
    const [w, d] = alongX ? [len, 0.08] : [0.08, len];
    mesh(root, setBoxWorldUV(box(w, 2.4, d), w, 2.4, d, 7, 2.4), fenceMat, (f.x1 + f.x2) / 2, y0 + 1.2, (f.z1 + f.z2) / 2);
  }
  // The pit: dirt, a permanent puddle.
  const p = c.pit;
  mesh(root, box(p.maxX - p.minX, 0.06, p.maxZ - p.minZ), M.dirt, (p.minX + p.maxX) / 2, y0 + 0.03, (p.minZ + p.maxZ) / 2).castShadow = false;
  mesh(root, new THREE.CylinderGeometry(1.8, 1.8, 0.03, 16), M.water, (p.minX + p.maxX) / 2, y0 + 0.08, (p.minZ + p.maxZ) / 2 + 2);
  // Half-built concrete skeleton with rebar sticking out.
  const sk = c.skeleton, rebar = lam({ color: '#8a4b2a' });
  for (const col of c.columns) {
    mesh(root, box(0.5, 7, 0.5), M.concrete, col.x, y0 + 3.5, col.z);
    for (const o of [-0.12, 0.12]) mesh(root, box(0.04, 1.1, 0.04), rebar, col.x + o, y0 + 7.5, col.z + o);
  }
  const skW = sk.maxX - sk.minX + 1, skD = sk.maxZ - sk.minZ + 1;
  mesh(root, box(skW, 0.25, skD), M.concrete, (sk.minX + sk.maxX) / 2, y0 + 3.5, (sk.minZ + sk.maxZ) / 2);
  mesh(root, box(skW * 0.55, 0.25, skD), M.concrete, sk.minX - 0.5 + (skW * 0.55) / 2, y0 + 7, (sk.minZ + sk.maxZ) / 2);
  // Tower crane, parked since the contractor "went abroad".
  const cr = c.crane;
  mesh(root, box(1.2, cr.h, 1.2), M.yellow, cr.x, y0 + cr.h / 2, cr.z);
  const top = new THREE.Group();
  top.position.set(cr.x, y0 + cr.h, cr.z);
  top.rotation.y = -0.75;
  root.add(top);
  mesh(top, box(20, 0.9, 0.9), M.yellow, 9, 0.45, 0);
  mesh(top, box(6, 0.9, 0.9), M.yellow, -3, 0.45, 0);
  mesh(top, box(2, 1.6, 1.4), M.concrete, -5.2, -0.4, 0);
  mesh(top, box(1.4, 1.4, 1.4), M.white, 0.9, -0.8, 0.9);
  mesh(top, box(0.4, 3, 0.4), M.yellow, 0, 2.3, 0);
  mesh(top, box(0.04, 10, 0.04), M.darkMetal, 13, -4.6, 0);
  mesh(top, box(0.5, 0.6, 0.5), M.orange, 13, -9.8, 0);
  // Entrance sign.
  const tex = textTexture({
    w: 512, h: 300, bg: '#f7f3e4', fg: '#1d3557', border: '#e85d04',
    lines: [
      { text: HE.world.tamaTitle, size: 34, y: 0.24 },
      { text: HE.world.tamaContractor, size: 38, y: 0.5 },
      { text: HE.world.tamaSign, size: 44, y: 0.77 },
    ],
  });
  const s = c.sign, signMat = lam({ map: tex });
  mesh(root, box(0.08, 1.65, 2.8), facesX(signMat, M.metal, M.metal), s.x + 0.3, y0 + 1.75, s.z);
  for (const o of [-1.2, 1.2]) mesh(root, box(0.08, 1.0, 0.08), M.metal, s.x + 0.3, y0 + 0.5, s.z + o);
}

function buildFountain(root, f, M) {
  const g = new THREE.Group();
  g.position.set(f.x, LAYOUT.curbH + 0.024, f.z);
  root.add(g);
  mesh(g, new THREE.CylinderGeometry(f.r, f.r + 0.25, 0.7, 24), M.white, 0, 0.35, 0);
  mesh(g, new THREE.CylinderGeometry(f.r - 0.3, f.r - 0.3, 0.06, 24), M.water, 0, 0.68, 0).castShadow = false;
  mesh(g, new THREE.CylinderGeometry(0.45, 0.7, 2.4, 8), M.concrete, 0, 1.6, 0);
  // Our own kinetic sculpture: stacked, slowly counter-rotating colored polygons.
  const colors = ['#d62828', '#f2c230', '#1d70b8', '#2a9d8f', '#e76f51'];
  const gears = colors.map((col, i) => {
    const r = 1.9 - i * 0.3;
    const m = mesh(g, new THREE.CylinderGeometry(r, r, 0.32, 7 + i), lam({ color: col, flatShading: true }), 0, 2.9 + i * 0.5, 0);
    m.rotation.x = (i % 2 ? 1 : -1) * 0.12;
    return m;
  });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const jet = mesh(g, new THREE.CylinderGeometry(0.04, 0.1, 1.7, 5), M.water, Math.cos(a) * (f.r - 0.9), 1.5, Math.sin(a) * (f.r - 0.9));
    jet.castShadow = false;
  }
  return (dt) => gears.forEach((m, i) => { m.rotation.y += dt * (i % 2 ? 0.35 : -0.25); });
}

/** Kiosk text materials, one per sign text. @type {Record<string, THREE.Material>} */
const kioskSigns = {};
function buildKiosk(root, k, M) {
  const g = new THREE.Group();
  g.position.set(k.x, (k.y ?? LAYOUT.curbH) + 0.024, k.z);
  g.rotation.y = -k.angle;
  root.add(g);
  mesh(g, box(3, 2.6, 3), M.white, 0, 1.3, 0);
  mesh(g, box(3.04, 0.45, 3.04), M.blue, 0, 2.4, 0);
  mesh(g, box(1.3, 0.1, 3.3), M.red, 2.1, 2.55, 0).rotation.z = 0.18;
  mesh(g, box(0.7, 1.05, 2.6), M.blue, 1.75, 0.52, 0);
  const key = k.sign ?? 'kiosk';
  kioskSigns[key] ??= lam({ map: textTexture({ w: 512, h: 128, bg: '#1d70b8', fg: '#ffffff', lines: [{ text: HE.world[key], size: 64, y: 0.55 }] }) });
  mesh(g, box(0.06, 0.6, 2.8), facesX(kioskSigns[key], M.metal, M.metal), 1.54, 3.0, 0);
}

function buildCafeFront(root, b, M) {
  const len = (b.maxZ - b.minZ) * 0.9, cz = (b.minZ + b.maxZ) / 2;
  mesh(root, box(2.4, 0.12, len), M.green, b.minX - 1.15, 3.25, cz).rotation.z = 0.12;
  mesh(root, box(0.05, 2.7, len * 0.85), M.glass, b.minX - 0.03, 1.5, cz);
  const tex = textTexture({ w: 1024, h: 128, bg: '#2f6b4f', fg: '#ffffff', lines: [{ text: `☕  ${HE.world.cafeSign}  🪑`, size: 76, y: 0.55 }] });
  mesh(root, box(0.06, 0.8, len * 0.62), facesX(M.metal, lam({ map: tex }), M.metal), b.minX - 0.05, 4.0, cz);
}

function buildStreetSigns(parentAt, signs, M) {
  /** @type {Record<string, THREE.Material>} */
  const mats = {};
  const plate = (key) => (mats[key] ??= lam({
    map: textTexture({ w: 512, h: 128, bg: '#f4f4f0', fg: '#123f7a', border: '#123f7a', lines: [{ text: HE.streets[key], size: 70, y: 0.55 }] }),
  }));
  const y0 = LAYOUT.curbH;
  const pole = new THREE.CylinderGeometry(0.05, 0.05, 3.1, 6), plateX = box(0.05, 0.42, 1.7), plateZ = box(1.7, 0.42, 0.05);
  for (const s of signs) {
    const root = parentAt(s.x, s.z);
    mesh(root, pole, M.darkMetal, s.x, y0 + 1.55, s.z);
    mesh(root, plateX, facesX(plate(s.ns), plate(s.ns), M.metal), s.x, y0 + 2.85, s.z);
    mesh(root, plateZ, facesZ(plate(s.ew), plate(s.ew), M.metal), s.x, y0 + 2.35, s.z);
  }
}

function buildRoadClosedSigns(parentAt, signs, M) {
  const tex = textTexture({
    w: 512, h: 256, bg: '#ffffff', fg: '#b00020', border: '#d62828',
    lines: [
      { text: `⚠ ${HE.world.roadWorks}`, size: 58, y: 0.25 },
      { text: HE.world.roadClosed, size: 46, y: 0.55 },
      { text: HE.world.roadClosedSub, size: 28, y: 0.82 },
    ],
  });
  const mat = lam({ map: tex });
  for (const s of signs) {
    const g = new THREE.Group();
    g.position.set(s.x, 0, s.z);
    g.rotation.y = -s.angle;
    parentAt(s.x, s.z).add(g);
    mesh(g, box(0.06, 1.3, 2.6), facesX(mat, M.metal, M.metal), 0.35, 1.75, 0);
    for (const o of [-1.1, 1.1]) mesh(g, box(0.06, 1.2, 0.06), M.metal, 0.35, 0.6, o);
  }
}
