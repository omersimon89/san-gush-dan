// @ts-check
import * as THREE from 'three';
import { HEBREW_FONT, BUILDING_COLORS } from '../render/materials.js';
import { boxMesh } from '../render/boxMerge.js';
import { HE } from '../ui/strings.he.js';
import { LAYOUT } from './mapLayout.js';
import { lam, box, mesh, sign } from './newRegionModels.js';

/**
 * Petah Tikva's two layers (world/censoredZone.js picks which one shows).
 * - normal (seen from outside): ordinary street-name signs, an ordinary billboard, and the two apartment blocks
 *   that are really volcanoes (`facades`, scaled down as the volcanoes rise).
 * - hidden (inside only): redaction bars, mosaic blocks, "[מצונזר]" signs, the scrambled billboard, the arch,
 *   the volcanoes (`rising`) with glowing craters, lava streaks and rivers, smoke and embers.
 * Sign poles and the billboard's leg are in both, so they live in the chunks.
 */
const CONFIG = {
  mosaicColors: ['#2b2b2b', '#555555', '#7a7a7a', '#a0a0a0', '#3d3d3d', '#c9c9c9'], mosaicPx: 16,
  rock: '#6b5243', ash: '#4a3a32', lava: '#ff6a00', smoke: 12, embers: 70,
};

/** @param {THREE.Object3D} root @param {any} L layout @param {any} M materials @param {any} chunks */
export function buildCensoredModels(root, L, M, chunks) {
  const P = L.petahTikva;
  if (!P) return null;
  const normal = new THREE.Group(), hidden = new THREE.Group();
  normal.name = 'petahTikva:normal'; hidden.name = 'petahTikva:hidden';
  root.add(normal, hidden);
  hidden.visible = false;
  const pole = lam({ color: '#555b61' });
  // Sign poles (both layers), then a street-name face outside and "[מצונזר]" inside.
  for (const s of P.signs) {
    mesh(chunks.get(s.x, s.z), box(0.12, 3.4, 0.12), pole, s.x, 1.7, s.z);
    for (const a of [s.angle, s.angle + Math.PI]) {
      sign(normal, HE.world.ptStreet, s.x, 3.2, s.z, 2.4, 0.6, a, '#1d5fa8', '#ffffff');
      sign(hidden, HE.world.censored, s.x, 3.2, s.z, 2.4, 0.6, a, '#111111', '#ffffff');
    }
  }
  // The billboard: one leg, an ordinary ad outside, a scrambled one inside.
  const B = P.billboard, y = 12 - B.h / 2 + 1;
  mesh(chunks.get(B.x, B.z), box(0.4, 12, 0.4), pole, B.x, 6, B.z);
  const tex = mosaicTexture(HE.world.ptBillboard);
  mesh(hidden, box(B.w, B.h, 0.3), lam({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.15 }), B.x, y, B.z);
  mesh(normal, box(B.w, B.h, 0.3), lam({ color: '#f2efe6' }), B.x, y, B.z);
  for (const a of [Math.PI / 2, -Math.PI / 2]) sign(normal, HE.world.ptAd, B.x, y, B.z + (a > 0 ? 0.17 : -0.17), B.w - 0.4, B.h - 0.4, a, '#2a9d8f', '#ffffff', HE.world.ptAdSub);
  buildRedactions(hidden, P);
  // The apartment blocks that hide the volcanoes: the same merged facade the chunks use, in their own group.
  const colors = BUILDING_COLORS.map((c) => new THREE.Color(c));
  const facades = P.facades.map((b) => {
    const g = new THREE.Group(), it = [{ ...b, minY: b.base ?? 0, maxY: (b.base ?? 0) + b.h, color: colors[b.color] }];
    const walls = boxMesh(it, M.facade, { top: false, uSize: 12, vSize: LAYOUT.floorH * 4, colors: true }), roof = boxMesh(it, M.roof, { sides: false, topSize: 4 });
    if (walls) g.add(walls);
    if (roof) g.add(roof);
    normal.add(g);
    return g;
  });
  const lavaTex = lavaTexture();
  const lavaMat = new THREE.MeshBasicMaterial({ map: lavaTex, color: '#ffffff' });
  const volcanoes = P.volcanoes.map((v) => buildVolcano(hidden, v, lavaMat));
  for (const r of P.lava) {
    const onWalk = Math.abs((r.minZ + r.maxZ) / 2 - P.mainZ) > P.main.width / 2;
    const m = mesh(hidden, box(r.maxX - r.minX, 0.05, r.maxZ - r.minZ), lavaMat, (r.minX + r.maxX) / 2, (onWalk ? L.curbH : 0) + 0.04, (r.minZ + r.maxZ) / 2);
    m.castShadow = false;
  }
  return { normal, hidden, facades, rising: volcanoes.map((v) => v.group), volcanoes, lavaTex };
}

/** Bars, mosaic blocks and the welcome arch (inside only). */
function buildRedactions(hidden, P) {
  const black = lam({ color: '#0d0d0d' });
  for (const b of P.bars) mesh(hidden, box(b.w, b.h, 0.12), black, b.x, b.y, b.z).castShadow = false; // facades face ±z
  const mats = CONFIG.mosaicColors.map((c) => lam({ color: c }));
  let k = 0;
  for (const p of P.pixels) {
    const h = p.s / 2, geo = box(h, h, h);
    for (let i = 0; i < 8; i++) {
      const dx = (i & 1 ? 0.5 : -0.5) * h, dy = (i & 2 ? 1.5 : 0.5) * h, dz = (i & 4 ? 0.5 : -0.5) * h;
      mesh(hidden, geo, mats[(k++ * 7 + i * 3) % mats.length], p.x + dx, 0.15 + dy, p.z + dz);
    }
  }
  const G = P.gate;
  for (const s of [-1, 1]) mesh(hidden, box(0.6, 7, 0.6), black, G.x, 3.5, G.z + s * (G.w / 2));
  mesh(hidden, box(0.8, 1.6, G.w + 0.6), black, G.x, 7.4, G.z);
  sign(hidden, HE.world.ptWelcome, G.x + 0.45, 7.4, G.z, G.w - 1, 1.2, 0, '#111111', '#ffffff');
  sign(hidden, HE.world.ptWelcome, G.x - 0.45, 7.4, G.z, G.w - 1, 1.2, Math.PI, '#111111', '#ffffff');
}

/** A cone of dark rock with a glowing crater and lava streaks; smoke puffs and embers for the zone to animate. */
function buildVolcano(hidden, v, lavaMat) {
  const group = new THREE.Group();
  group.position.set(v.x, 0, v.z);
  hidden.add(group);
  const rock = lam({ color: CONFIG.rock, flatShading: true }), ash = lam({ color: CONFIG.ash, flatShading: true });
  const top = v.r * 0.38;
  mesh(group, new THREE.CylinderGeometry(top, v.r, v.h, 9), rock, 0, v.h / 2, 0);
  mesh(group, new THREE.CylinderGeometry(top * 1.05, top * 1.6, v.h * 0.18, 9), ash, 0, v.h * 0.91, 0); // the scorched rim
  const crater = new THREE.MeshBasicMaterial({ color: '#ffb020' });
  mesh(group, new THREE.CylinderGeometry(top * 0.8, top * 0.8, 0.3, 9), crater, 0, v.h - 0.1, 0).castShadow = false;
  // Streaks down the slope.
  const slope = Math.atan2(v.r - top, v.h), len = Math.hypot(v.r - top, v.h) * 0.8;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4, arm = new THREE.Group();
    arm.rotation.y = a;
    group.add(arm);
    const s = mesh(arm, box(0.45, len, 0.12), lavaMat, (top + v.r) / 2 + 0.08, v.h * 0.45, 0);
    s.rotation.z = slope;
    s.castShadow = false;
  }
  const smokeMat = new THREE.MeshLambertMaterial({ color: '#555150', transparent: true, opacity: 0.55, depthWrite: false });
  const smoke = [];
  for (let i = 0; i < CONFIG.smoke; i++) {
    const m = mesh(group, new THREE.IcosahedronGeometry(1, 0), smokeMat.clone(), 0, v.h, 0);
    m.castShadow = false;
    smoke.push({ m, t: i / CONFIG.smoke, dx: Math.sin(i * 2.4), dz: Math.cos(i * 1.7) });
  }
  const pos = new Float32Array(CONFIG.embers * 3), vel = new Float32Array(CONFIG.embers * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const embers = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffb347', size: 0.45, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  embers.frustumCulled = false;
  group.add(embers);
  return { v, group, crater, smoke, embers, pos, vel, burst: 0, next: 2 + Math.random() * 4 };
}

/** Molten rock: orange-yellow blotches with dark crust (scrolled by the zone). */
function lavaTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  g.fillStyle = '#e04a00'; g.fillRect(0, 0, 128, 128);
  let s = 11;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = ['#ffb020', '#ff7b00', '#ffd34d', '#7a1d00'][Math.floor(rnd() * 4)];
    g.beginPath(); g.arc(rnd() * 128, rnd() * 128, 4 + rnd() * 12, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A mosaic texture with a line of text over it (the "scrambled" billboard). */
function mosaicTexture(text, w = 512, h = 256) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  const px = CONFIG.mosaicPx;
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const hues = ['#e76f51', '#f4a261', '#2a9d8f', '#264653', '#e9c46a', '#8ab17d', '#b5838d'];
  for (let y = 0; y < h; y += px) for (let x = 0; x < w; x += px) { ctx.fillStyle = hues[Math.floor(rnd() * hues.length)]; ctx.fillRect(x, y, px, px); }
  ctx.fillStyle = '#111111';
  ctx.fillRect(0, h * 0.36, w, h * 0.28);
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${Math.round(h * 0.17)}px ${HEBREW_FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}
