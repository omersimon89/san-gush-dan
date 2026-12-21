// @ts-check
import * as THREE from 'three';
import { textTexture } from '../render/materials.js';
import { HE } from '../ui/strings.he.js';

/**
 * Meshes for the interiors' decorations (layout: world/layout/interiorDecor.js): clothes racks with bright garments,
 * mannequins, sale bins, "1+1" boards, plants, counters and carts with signs, sale banners over the shopfronts, a light
 * strip along every shop, and in the terminal the queue stanchions, flight boards, the gate's frame and the baggage
 * belt (suitcases going round). Returns tick(dt) for what moves.
 */
const lam = (o) => new THREE.MeshLambertMaterial(o);
const GARMENTS = ['#e63946', '#f1faee', '#a8dadc', '#457b9d', '#ffb703', '#8338ec', '#06d6a0', '#ef476f', '#118ab2'];
const BAGS = ['#1d3557', '#e63946', '#2a9d8f', '#f4a261', '#6c757d', '#8338ec', '#111111'];

/** @param {THREE.Group} g @param {any} L the interior layout @param {any} S its style colors */
export function buildDecor(g, L, S) {
  const metal = lam({ color: '#adb5bd' }), white = lam({ color: '#f8f9fa' }), wood = lam({ color: '#8d5a3b' });
  const add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m; };
  const garments = GARMENTS.map((c) => lam({ color: c }));
  const banners = HE.mall.banners;
  for (const d of L.decor ?? []) {
    const ry = Math.PI / 2 - d.angle, y = d.y;
    const k = d.i;
    if (d.kind === 'rack') {
      add(new THREE.BoxGeometry(1.4, 0.05, 0.05), metal, d.x, y + 1.5, d.z, ry);
      for (const s of [-0.65, 0.65]) add(new THREE.BoxGeometry(0.05, 1.5, 0.05), metal, d.x + Math.cos(d.angle + Math.PI / 2) * s, y + 0.75, d.z + Math.sin(d.angle + Math.PI / 2) * s);
      for (let n = 0; n < 5; n++) {
        const s = -0.5 + n * 0.25;
        add(new THREE.BoxGeometry(0.06, 0.8, 0.5), garments[(k + n) % garments.length], d.x + Math.cos(d.angle + Math.PI / 2) * s, y + 1.05, d.z + Math.sin(d.angle + Math.PI / 2) * s, ry + Math.PI / 2);
      }
    } else if (d.kind === 'mannequin') {
      add(new THREE.CylinderGeometry(0.25, 0.3, 0.06, 12), metal, d.x, y + 0.03, d.z);
      add(new THREE.CylinderGeometry(0.17, 0.12, 0.75, 8), garments[k % garments.length], d.x, y + 1.2, d.z);
      add(new THREE.CylinderGeometry(0.12, 0.08, 0.75, 8), garments[(k + 3) % garments.length], d.x, y + 0.45, d.z);
      add(new THREE.SphereGeometry(0.13, 10, 8), white, d.x, y + 1.72, d.z);
    } else if (d.kind === 'bin') {
      add(new THREE.BoxGeometry(1.0, 0.7, 0.8), wood, d.x, y + 0.35, d.z, ry);
      for (let n = 0; n < 4; n++) add(new THREE.BoxGeometry(0.3, 0.12, 0.25), garments[(k + n * 2) % garments.length], d.x + (n % 2 - 0.5) * 0.4, y + 0.76, d.z + (Math.floor(n / 2) - 0.5) * 0.3, ry + n);
      card(g, banners[k % banners.length], d.x, y + 1.05, d.z, d.angle, 0.8, 0.3, S.accent);
    } else if (d.kind === 'board') {
      const b = add(new THREE.BoxGeometry(0.7, 1.0, 0.05), lam({ color: '#212529' }), d.x, y + 0.6, d.z, ry);
      b.rotation.x = -0.12;
      card(g, banners[k % banners.length], d.x + Math.cos(d.angle) * 0.04, y + 0.65, d.z + Math.sin(d.angle) * 0.04, d.angle, 0.62, 0.5, '#212529', '#ffd23f');
    } else if (d.kind === 'plant') {
      add(new THREE.CylinderGeometry(0.3, 0.25, 0.5, 10), lam({ color: '#6c584c' }), d.x, y + 0.25, d.z);
      add(new THREE.IcosahedronGeometry(0.55, 0), lam({ color: '#52b788', flatShading: true }), d.x, y + 0.95, d.z);
    } else if (d.kind === 'counter') {
      add(new THREE.BoxGeometry(1.4, 1.0, 0.7), lam({ color: S.accent }), d.x, y + 0.5, d.z, ry);
      add(new THREE.BoxGeometry(1.5, 0.06, 0.8), white, d.x, y + 1.03, d.z, ry);
      add(new THREE.BoxGeometry(0.3, 0.25, 0.2), lam({ color: '#343a40', emissive: '#2a9d8f', emissiveIntensity: 0.5 }), d.x, y + 1.18, d.z, ry);
    } else if (d.kind === 'cart') {
      const c = L.counters.find((q) => Math.abs(q.x - d.x) < 0.1);
      add(new THREE.BoxGeometry(2.2, 1.05, 1.2), lam({ color: S.accent }), d.x, 0.53, d.z);
      add(new THREE.BoxGeometry(2.4, 0.08, 1.4), white, d.x, 1.1, d.z);
      for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.06, 1.3, 0.06), metal, d.x + s * 1.05, 1.75, d.z - 0.55);
      const roof = add(new THREE.BoxGeometry(2.6, 0.08, 1.6), lam({ color: '#ffffff' }), d.x, 2.42, d.z - 0.2);
      roof.rotation.x = 0.12;
      card(g, HE.mall.carts[c?.kind] ?? HE.shops.signs[c?.kind] ?? '', d.x, 2.15, d.z + 0.45, Math.PI / 2, 2.1, 0.42, S.accent);
    }
  }
  // Sale banners above every shop sign, and a warm light strip along each shopfront.
  const strip = lam({ color: '#fff3bf', emissive: '#ffe066', emissiveIntensity: 0.9 });
  for (const b of L.banners ?? []) {
    if (b.i % 3 === 0) card(g, banners[b.i % banners.length], b.x + Math.cos(b.angle) * 0.6, b.y + 1.0, b.z + Math.sin(b.angle) * 0.6, b.angle, 1.8, 0.55, '#e63946');
    const sh = L.shops.find((s) => s.i === b.i);
    if (sh) add(new THREE.BoxGeometry(Math.max(1, sh.w - 0.8), 0.08, 0.12), strip, b.x + Math.cos(b.angle) * 0.1, b.y - 0.7, b.z + Math.sin(b.angle) * 0.1, Math.PI / 2 - b.angle);
  }
  return L.spec.centerpiece === 'terminal' ? terminal(g, L, S, add, metal) : () => {};
}

/** A small text card (both sides readable from its front). */
function card(g, text, x, y, z, angle, w, h, bg, fg = '#ffffff') {
  if (!text) return;
  const tex = textTexture({ w: 512, h: Math.max(64, Math.round((512 * h) / w)), bg, fg, lines: [{ text, size: Math.min(90, ((512 * h) / w) * 0.62), y: 0.55 }] });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lam({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.3 }));
  m.position.set(x, y, z);
  m.rotation.y = Math.PI / 2 - angle;
  g.add(m);
}

/** Terminal extras; returns the tick that runs the baggage belt. */
function terminal(g, L, S, add, metal) {
  const T = HE.terminal;
  for (const s of L.stanchions ?? []) { add(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 6), metal, s.x, 0.48, s.z); add(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 10), metal, s.x, 0.02, s.z); }
  const rope = lam({ color: '#c1121f' });
  for (const s of L.solids.filter((q) => q.tag === 'rope')) add(new THREE.BoxGeometry(s.maxX - s.minX, 0.05, 0.05), rope, (s.minX + s.maxX) / 2, 0.85, (s.minZ + s.maxZ) / 2);
  for (const b of L.boards ?? []) {
    const rows = b.kind === 'departures' ? T.fids : T.arrivals, title = b.kind === 'departures' ? T.fidsTitle : T.arrivalsTitle;
    const h = 512 * (rows.length + 1.5) / 9;
    const tex = textTexture({ w: 1024, h: Math.round(h), bg: '#0b2545', fg: '#ffd23f', lines: [{ text: title, size: 44, y: 0.6 / (rows.length + 1.5) }, ...rows.map((r, i) => ({ text: r.join('   ·   '), size: 38, y: (i + 1.6) / (rows.length + 1.5) }))] });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(b.w, (b.w * h) / 1024), lam({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.6 }));
    m.position.set(b.x, b.y, b.z + 0.05); m.rotation.y = Math.PI / 2 - b.angle;
    g.add(m);
  }
  // Signs: check-in, security, baggage, gates.
  const C = L.center, signs = [[T.checkin, C.x, 3.6, C.z - 6.2, 6], [T.security, C.x, 3.4, C.z + 1.2, 5], [T.baggage, L.carousel.x, 2.6, L.carousel.z - 1.6, 7]];
  for (const [text, x, y, z, w] of signs) card(g, text, x, y, z, Math.PI / 2, w, 0.7, S.accent);
  if (L.gateInside) {
    const gx = L.gateInside.x, gz = L.rect.minZ + 0.1;
    add(new THREE.PlaneGeometry(3.2, 3), lam({ color: '#20303a', emissive: '#1b2a33' }), gx, 1.5, gz + 0.02);
    for (const s of [-1.75, 1.75]) add(new THREE.BoxGeometry(0.25, 3.3, 0.3), metal, gx + s, 1.65, gz + 0.15);
    card(g, T.gate, gx, 3.6, gz + 0.12, Math.PI / 2, 3.4, 0.7, '#1d70b8');
    card(g, T.gates, gx, 5.4, gz + 0.12, Math.PI / 2, 7, 0.8, '#0b2545', '#ffd23f');
  }
  // The baggage belt: suitcases riding an oval loop on top of the carousel.
  const K = L.carousel, n = 14, bags = [];
  for (let i = 0; i < n; i++) {
    const m = add(new THREE.BoxGeometry(0.75, 0.45 + (i % 3) * 0.08, 0.5), lam({ color: BAGS[i % BAGS.length] }), K.x, K.y + 0.25, K.z);
    bags.push({ m, u: i / n + (i % 2) * 0.013 });
  }
  const per = 2 * (2 * K.hw) + Math.PI * K.hd * 2; // loop length
  return (/** @type {number} */ dt) => {
    for (const b of bags) {
      b.u = (b.u + (dt * 0.55) / per) % 1;
      const s = b.u * per, straight = 2 * K.hw, arc = Math.PI * K.hd;
      let x, z, a;
      if (s < straight) { x = K.x - K.hw + s; z = K.z - K.hd; a = 0; }
      else if (s < straight + arc) { const t = (s - straight) / K.hd; x = K.x + K.hw + Math.sin(t) * K.hd; z = K.z - Math.cos(t) * K.hd; a = t; }
      else if (s < 2 * straight + arc) { x = K.x + K.hw - (s - straight - arc); z = K.z + K.hd; a = Math.PI; }
      else { const t = (s - 2 * straight - arc) / K.hd; x = K.x - K.hw - Math.sin(t) * K.hd; z = K.z + Math.cos(t) * K.hd; a = Math.PI + t; }
      b.m.position.x = x; b.m.position.z = z; b.m.rotation.y = -a;
    }
  };
}
