// @ts-check
import * as THREE from 'three';
import { textTexture, setBoxWorldUV } from '../render/materials.js';
import { instanceModel, local } from '../render/instancing.js';
import { Crowd } from '../render/Crowd.js';
import { terrainHeight } from './terrain.js';
import { HE } from '../ui/strings.he.js';

/**
 * Set pieces of the regions added after Phase 4: Dizengoff Center, hotel signs, beachgoers and lifeguard towers,
 * Haifa's containers and cranes, pines, the Hermon ski lift and lodge, the mud spa, Eilat's No-VAT Mall and Taba.
 */
const lam = (o) => new THREE.MeshLambertMaterial(o);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
/** A flat sign with Hebrew text facing `angle` (0 = +x). */
function sign(parent, text, x, y, z, w, h, angle, colors = { bg: '#1b1b1b', fg: '#ffffff' }) {
  const tex = textTexture({ w: 1024, h: Math.round((1024 * h) / w), bg: colors.bg, fg: colors.fg, lines: [{ text, size: Math.min(110, (1024 * h) / w * 0.6), y: 0.55 }] });
  const m = mesh(parent, new THREE.PlaneGeometry(w, h), lam({ map: tex }), x, y, z);
  m.rotation.y = Math.PI / 2 - angle;
  return m;
}

/**
 * @param {THREE.Object3D} root @param {any} L layout @param {any} M materials
 * @param {import('../render/Chunks.js').Chunks} chunks @param {import('../physics/Colliders.js').Colliders} col
 */
export function buildRegionModels(root, L, M, chunks, col) {
  /** @type {((dt:number) => void)[]} */
  const anim = [];
  const T = (x, z) => terrainHeight(L.terrain, x, z);
  if (L.dizCenter) buildDizCenter(chunks.get(0, -110), L.dizCenter, M);
  for (const s of L.hotelSigns) sign(chunks.get(s.x, s.z), HE.world[s.name], s.x - 0.05, s.y, s.z, 12, 2.4, Math.PI, { bg: '#ffffff', fg: '#1d3557' });

  // Lifeguard towers and the people on the beach.
  for (const g of L.lifeguards) {
    const p = chunks.get(g.x, g.z);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) mesh(p, box(0.15, 3, 0.15), M.wood, g.x + dx * 1.1, 1.5, g.z + dz * 1.1);
    mesh(p, box(2.8, 0.2, 2.8), M.wood, g.x, 3, g.z);
    mesh(p, box(2.4, 1.6, 2.4), M.white, g.x, 3.9, g.z);
    mesh(p, new THREE.ConeGeometry(2.1, 1, 4), M.red, g.x, 5.2, g.z).rotation.y = Math.PI / 4;
  }
  if (L.beachgoers.length) {
    const crowd = new Crowd(root, L.beachgoers.length);
    const shirts = ['#e63946', '#ffb703', '#2a9d8f', '#f1faee', '#ff99c8', '#457b9d'], skins = ['#e0ac69', '#c68642', '#f1c27d', '#8d5524'];
    L.beachgoers.forEach((b, i) => {
      crowd.setLook(i, { skin: skins[i % skins.length], hair: '#2b1d12', shirt: shirts[i % shirts.length], pants: '#1d70b8' });
      crowd.pose(i, { x: b.x, y: 0.35, z: b.z, angle: b.angle, phase: 0, amount: 0, fall: 0, sitting: true });
    });
    crowd.commit();
  }

  // Haifa port.
  if (L.containers.length) {
    const cGeo = box(1, 1, 1);
    chunks.each(L.containers.map((c) => ({ x: c.x, y: c.y + c.h / 2, z: c.z, sx: c.len, sy: c.h, sz: c.w, color: new THREE.Color(c.color) })), (it) => it, 'far',
      (g, batch) => instanceModel(g, [{ geo: cGeo, mat: lam({ color: '#ffffff' }), colorOf: (it) => it.color }], batch));
  }
  for (const c of L.cranes) {
    const p = chunks.get(c.x, c.z);
    for (const dx of [-5, 5]) mesh(p, box(0.8, 30, 0.8), M.orange, c.x + dx, 15, c.z);
    mesh(p, box(12, 1.2, 1.2), M.orange, c.x, 29, c.z);
    mesh(p, box(1.2, 1.2, 40), M.orange, c.x, 30, c.z + 8);
    mesh(p, box(2.5, 2, 2.5), M.darkMetal, c.x, 28, c.z + 14);
  }

  // Pines (snowy ones on the Hermon).
  const pine = (snow) => [
    { geo: new THREE.CylinderGeometry(0.18, 0.25, 2, 5), mat: M.trunk, local: local(0, 1, 0) },
    { geo: new THREE.ConeGeometry(1.9, 3.4, 7), mat: snow ? lam({ color: '#e9f0f2', flatShading: true }) : lam({ color: '#2f6b3a', flatShading: true }), local: local(0, 3.2, 0) },
    { geo: new THREE.ConeGeometry(1.3, 2.6, 7), mat: lam({ color: '#3c7d44', flatShading: true }), local: local(0, 4.9, 0) },
  ];
  for (const snow of [false, true]) {
    const list = L.props.pines.filter((p) => !!p.snow === snow).map((p) => ({ ...p, y: col.groundHeight(p.x, p.z) - 0.2 }));
    chunks.each(list, (it) => it, 'far', (g, batch) => instanceModel(g, pine(snow), batch));
  }

  if (L.skiLift) anim.push(buildSkiLift(root, L.skiLift, M, T));
  if (L.lodge) { const lo = L.lodge; sign(chunks.get(lo.minX, lo.minZ), HE.world.lodgeSign, lo.minX - 0.1, lo.base + 6.8, (lo.minZ + lo.maxZ) / 2, 10, 1.8, Math.PI, { bg: '#7a2e1d', fg: '#fff3d6' }); }
  if (L.spa) { const h = L.spa.hotel; sign(chunks.get(h.maxX, h.minZ), HE.world.spaSign, h.maxX + 0.1, 19, (h.minZ + h.maxZ) / 2, 14, 2.6, 0, { bg: '#6b4e36', fg: '#fff3d6' }); }
  if (L.eilatMall) buildMall(chunks.get(L.eilatMall.minX, L.eilatMall.minZ), L.eilatMall, M);
  if (L.taba) buildTaba(chunks.get(L.taba.x, 1080), L.taba, M);
  const holes = buildSuddenSinkholes(root, L.suddenSinkholes, M);
  anim.push(holes.update);
  return { update: (/** @type {number} */ dt) => anim.forEach((fn) => fn(dt)), openSinkhole: holes.open, closeSinkhole: holes.close };
}

/** Two concrete wings with colorful bands, a glass bridge over the street, and the spiral car ramp. */
function buildDizCenter(p, D, M) {
  const concrete = lam({ color: '#d9d2c3' }), bands = [lam({ color: '#e76f51' }), lam({ color: '#2a9d8f' }), lam({ color: '#e9c46a' })];
  D.wings.forEach((w, i) => {
    const cx = (w.minX + w.maxX) / 2, cz = (w.minZ + w.maxZ) / 2, wd = w.maxX - w.minX, dd = w.maxZ - w.minZ;
    mesh(p, setBoxWorldUV(box(wd, D.podium, dd), wd, D.podium, dd, 8, 8), concrete, cx, D.podium / 2, cz);
    mesh(p, box(wd * 0.7, D.upper, dd * 0.75), concrete, cx + (i ? 3 : -3), D.podium + D.upper / 2, cz - 1);
    for (let k = 0; k < 3; k++) mesh(p, box(wd + 0.3, 0.7, dd + 0.3), bands[(k + i) % 3], cx, 3 + k * 3.6, cz);
    mesh(p, box(wd + 0.4, 3, 0.2), M.glassTower, cx, 1.6, w.maxZ + 0.1); // shop windows
    sign(p, HE.world.dizCenter, cx, D.podium - 2, w.maxZ + 0.25, 16, 2.2, Math.PI / 2, { bg: '#1d3557', fg: '#ffd166' });
  });
  const b = D.bridge, bw = b.maxX - b.minX, bd = b.maxZ - b.minZ;
  mesh(p, box(bw, b.y1 - b.y0, bd), M.blueGlass, 0, (b.y0 + b.y1) / 2, (b.minZ + b.maxZ) / 2);
  mesh(p, box(bw, 0.5, bd + 0.6), concrete, 0, b.y0, (b.minZ + b.maxZ) / 2);
  const r = D.ramp;
  const ramp = mesh(p, new THREE.CylinderGeometry(r.r, r.r, r.h, 18, 1, true), concrete, r.x, r.h / 2, r.z);
  /** @type {THREE.Material} */ (ramp.material).side = THREE.DoubleSide;
  for (let k = 1; k < 5; k++) mesh(p, new THREE.TorusGeometry(r.r, 0.25, 4, 18).rotateX(Math.PI / 2), bands[k % 3], r.x, k * (r.h / 5), r.z);
}

/** Pylons up the slope, a cable, and chairs that go round forever. */
function buildSkiLift(root, S, M, T) {
  const g = new THREE.Group();
  root.add(g);
  const f = S.from, t = S.to, n = S.pylons, top = 11;
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const u = k / n, x = f.x + (t.x - f.x) * u, z = f.z + (t.z - f.z) * u, y = T(x, z);
    mesh(g, box(0.6, top, 0.6), M.darkMetal, x, y + top / 2, z);
    mesh(g, box(0.4, 0.4, 4), M.yellow, x, y + top, z).rotation.y = -Math.atan2(t.z - f.z, t.x - f.x);
    pts.push(new THREE.Vector3(x, y + top - 0.3, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  mesh(g, new THREE.TubeGeometry(curve, 60, 0.06, 4), M.black);
  const chairs = [], N = 14, seat = lam({ color: '#c0392b' });
  for (let k = 0; k < N; k++) {
    const c = new THREE.Group();
    mesh(c, box(0.06, 1.6, 0.06), M.metal, 0, -0.8, 0);
    mesh(c, box(0.9, 0.12, 1.4), seat, 0, -1.6, 0);
    mesh(c, box(0.12, 0.8, 1.4), seat, -0.4, -1.25, 0);
    g.add(c);
    chairs.push(c);
  }
  let s = 0;
  const p = new THREE.Vector3();
  return (dt) => {
    if (!(dt > 0)) return; // paused, or a negative first frame
    s = (s + dt * 0.025) % 1;
    chairs.forEach((c, k) => { curve.getPointAt((s + k / N) % 1, p); c.position.copy(p); });
  };
}

/** The No-VAT Mall: a big box, a shopfront band and a sign that says it all. */
function buildMall(p, m, M) {
  const w = m.maxX - m.minX, d = m.maxZ - m.minZ, cx = (m.minX + m.maxX) / 2, cz = (m.minZ + m.maxZ) / 2;
  mesh(p, box(w, m.h, d), lam({ color: '#f1e3c8' }), cx, m.h / 2, cz);
  mesh(p, setBoxWorldUV(box(w + 0.2, 4, d + 0.2), w, 4, d, 8, 8), M.glassTower, cx, 2.2, cz);
  sign(p, HE.world.noVatMall, cx, m.h - 2.5, m.minZ - 0.15, 30, 3.4, -Math.PI / 2, { bg: '#e63946', fg: '#ffffff' });
  sign(p, HE.world.noVatSub, cx, m.h - 6, m.minZ - 0.15, 22, 1.8, -Math.PI / 2, { bg: '#ffffff', fg: '#e63946' });
}

/** The border: a booth, a red-and-white boom across the road, a long fence and a sign. */
function buildTaba(p, T, M) {
  const [z0, z1] = T.gateZ, len = z1 - z0;
  mesh(p, box(0.3, 1.2, 0.3), M.darkMetal, T.x, 0.6, z1 + 0.4);
  const boom = new THREE.Group();
  boom.position.set(T.x, 1.15, z1);
  p.add(boom);
  for (let k = 0; k < 6; k++) mesh(boom, box(0.18, 0.18, len / 6), k % 2 ? M.white : M.red, 0, 0, -(k + 0.5) * (len / 6));
  mesh(p, box(3.5, 3, 4), M.white, T.x - 3.25, 1.5, z1 + 6);
  mesh(p, box(3.9, 0.3, 4.4), M.blue, T.x - 3.25, 3.15, z1 + 6);
  for (const [a, b] of [[T.fenceZ[0], z0], [z1, T.fenceZ[1]]]) {
    const fl = b - a;
    mesh(p, setBoxWorldUV(box(0.15, 2.8, fl), 0.15, 2.8, fl, 3, 2.8), lam({ color: '#9aa3a8', transparent: true, opacity: 0.75 }), T.x + 1.3, 1.4, (a + b) / 2);
  }
  sign(p, HE.world.tabaSign, T.x - 0.5, 4.6, z0 - 3, 8, 1.6, Math.PI, { bg: '#0b6e3a', fg: '#ffffff' });
}

/** Route 90's sinkholes: hidden until Hazards opens one, then the pit grows out of the asphalt in a second. */
function buildSuddenSinkholes(root, list, M) {
  const pit = lam({ color: '#120d0a' });
  const items = list.map((s) => {
    const g = new THREE.Group();
    g.position.set(s.x, 0, s.z);
    g.visible = false;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), pit);
    disc.position.y = 0.06;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.2, 5, 20).rotateX(Math.PI / 2), M.dirtTex);
    rim.scale.set(1, 1, 0.6); rim.position.y = 0.07;
    g.add(disc, rim);
    root.add(g);
    return { g, r: s.r, t: 0, open: false };
  });
  return {
    open: (/** @type {number} */ i) => { const it = items[i]; if (it) { it.open = true; it.g.visible = true; } },
    close: (/** @type {number} */ i) => { const it = items[i]; if (it) { it.open = false; it.t = 0; it.g.visible = false; } },
    update: (/** @type {number} */ dt) => {
      for (const it of items) if (it.open && it.t < 1) { it.t = Math.min(1, it.t + dt * 2.5); const s = it.r * (0.2 + 0.8 * it.t); it.g.scale.set(s, 1, s); }
    },
  };
}