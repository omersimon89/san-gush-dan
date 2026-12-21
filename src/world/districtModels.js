// @ts-check
import * as THREE from 'three';
import { canvasTexture, textTexture, setBoxWorldUV, HEBREW_FONT } from '../render/materials.js';
import { instanceModel, local } from '../render/instancing.js';
import { boxMesh } from '../render/boxMerge.js';
import { HE } from '../ui/strings.he.js';

/**
 * Meshes for the Phase 4 districts: glass towers (Azrieli-style trio, Diamond Exchange), the Bursa crater,
 * Ayalon jersey barriers, highway signs, and the desert (sinkholes, rocks, acacias, dunes, the Dead Sea).
 */

const lam = (o) => new THREE.MeshLambertMaterial(o);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function mesh(parent, geo, mat, x = 0, y = 0, z = 0, shadows = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = shadows;
  parent.add(m);
  return m;
}
/** Scale a cylinder's UVs to tile every `size` meters around and up. */
function tileCylinder(geo, r, h, size) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 2 * Math.PI * r) / size, (uv.getY(i) * h) / size);
  return geo;
}

/**
 * @param {THREE.Object3D} root @param {any} layout @param {any} M
 * @param {import('../render/Chunks.js').Chunks} chunks
 */
export function buildDistrictModels(root, layout, M, chunks) {
  const towers = new THREE.Group();
  towers.name = 'towers';
  root.add(towers); // tall: always drawn (fog hides them far away)
  /** @type {((dt:number) => void)[]} */
  const animated = [];
  for (const t of layout.towers) animated.push(buildTower(towers, t, M));
  if (layout.helipad) buildHelipad(towers, layout.helipad, M);
  if (layout.crater) buildCrater(chunks.get(layout.crater.pit.minX, layout.crater.pit.minZ), layout.crater, M);
  chunks.each(layout.jersey.map((b) => ({ ...b, minY: b.y ?? 0, maxY: (b.y ?? 0) + 1.0 })), (b) => ({ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 }), 'far', (g, list) => {
    const m = boxMesh(list, M.concrete, { uSize: 2, vSize: 2 });
    if (m) g.add(m);
  });
  for (const s of layout.highwaySigns) buildHighwaySign(chunks.get(s.x, s.z), s, M);
  buildDesertProps(chunks, layout, M);
  buildSea(root, layout, M);
  return { update: (/** @type {number} */ dt) => animated.forEach((fn) => fn(dt)) };
}

function buildTower(parent, t, M) {
  const mat = t.style === 'mall' ? M.mall : t.style === 'blueGlass' ? M.blueGlass : M.glassTower;
  const y = t.y0 + t.h / 2;
  if (t.kind === 'cyl' || t.kind === 'tri') {
    const geo = tileCylinder(new THREE.CylinderGeometry(t.r, t.r, t.h, t.kind === 'cyl' ? 28 : 3), t.r, t.h, 8);
    const m = mesh(parent, geo, mat, t.x, y, t.z);
    if (t.angle) m.rotation.y = t.angle;
    mesh(parent, new THREE.CylinderGeometry(t.r * 0.97, t.r * 0.97, 2.5, t.kind === 'cyl' ? 28 : 3), M.concrete, t.x, t.y0 + t.h + 1.25, t.z).rotation.y = t.angle ?? 0;
  } else {
    const w = t.maxX - t.minX, d = t.maxZ - t.minZ, cx = (t.minX + t.maxX) / 2, cz = (t.minZ + t.maxZ) / 2;
    const geo = t.style === 'mall' ? box(w, t.h, d) : setBoxWorldUV(box(w, t.h, d), w, t.h, d, 8, 8);
    mesh(parent, geo, mat, cx, y, cz);
    if (t.style === 'mall') {
      mesh(parent, setBoxWorldUV(box(w + 0.2, 4, d + 0.2), w, 4, d, 8, 8), M.glassTower, cx, 6, cz); // shopfront band
      const sign = lam({ map: textTexture({ w: 1024, h: 128, bg: '#1b1b1b', fg: '#ffffff', lines: [{ text: HE.world.mallSign, size: 70, y: 0.55 }] }) });
      mesh(parent, box(18, 2.2, 0.1), [M.metal, M.metal, M.metal, M.metal, sign, M.metal], cx, t.h - 2, t.maxZ + 0.15);
    } else {
      mesh(parent, box(w * 0.4, 6, d * 0.4), M.concrete, cx, t.y0 + t.h + 3, cz); // plant room
      mesh(parent, new THREE.CylinderGeometry(0.15, 0.15, 14, 5), M.metal, cx, t.y0 + t.h + 13, cz);
    }
    if (t.crown === 'diamond') {
      const gem = mesh(parent, new THREE.OctahedronGeometry(6, 0), lam({ color: '#cfefff', emissive: '#3a6f8f', flatShading: true, transparent: true, opacity: 0.9 }), cx, t.y0 + t.h + 12, cz);
      gem.scale.y = 1.5;
      return (dt) => { gem.rotation.y += dt * 0.4; };
    }
  }
  return () => {};
}

function buildHelipad(parent, h, M) {
  const tex = canvasTexture(256, 256, (g, w) => {
    g.fillStyle = '#2b2f33'; g.fillRect(0, 0, w, w);
    g.strokeStyle = '#f2c230'; g.lineWidth = 12; g.beginPath(); g.arc(w / 2, w / 2, w * 0.4, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#ffffff'; g.font = `900 150px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', w / 2, w / 2 + 8);
  });
  mesh(parent, new THREE.CylinderGeometry(9, 9, 0.4, 24), [M.concrete, lam({ map: tex }), M.concrete], h.x, h.y + 2.7, h.z);
}

/** Fence with a pizza-tower banner, dirt walls, ramp edges, a puddle, a lonely excavator and the billboard. */
function buildCrater(parent, c, M) {
  const p = c.pit, y0 = c.floorY, wallH = 0.15 - y0, t = 0.3;
  const walls = [
    { minX: p.minX, maxX: p.maxX, minZ: p.minZ, maxZ: p.minZ + t },
    { minX: p.minX, maxX: p.minX + t, minZ: p.minZ, maxZ: p.maxZ },
    { minX: p.maxX - t, maxX: p.maxX, minZ: p.minZ, maxZ: p.maxZ },
    { minX: p.minX, maxX: c.ramp.minX, minZ: p.maxZ - t, maxZ: p.maxZ },
    { minX: c.ramp.maxX, maxX: p.maxX, minZ: p.maxZ - t, maxZ: p.maxZ },
  ].map((w) => ({ ...w, minY: y0, maxY: y0 + wallH }));
  parent.add(/** @type {THREE.Mesh} */ (boxMesh(walls, M.dirtTex, { uSize: 4, vSize: 4 })));
  const banner = canvasTexture(512, 176, (g, w, h) => {
    g.fillStyle = '#b3261e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f2c230'; g.fillRect(0, 10, w, 8); g.fillRect(0, h - 18, w, 8);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    g.font = `800 44px ${HEBREW_FONT}`; g.fillText(HE.world.pizzaBanner, w / 2, h / 2);
  }, { repeat: true });
  const fenceMat = lam({ map: banner });
  for (const f of c.fences) {
    const len = Math.hypot(f.x2 - f.x1, f.z2 - f.z1), alongX = f.z1 === f.z2;
    const [w, d] = alongX ? [len, 0.08] : [0.08, len];
    mesh(parent, setBoxWorldUV(box(w, 2.4, d), w, 2.4, d, 7, 2.4), fenceMat, (f.x1 + f.x2) / 2, 0.15 + 1.2, (f.z1 + f.z2) / 2);
  }
  mesh(parent, new THREE.CylinderGeometry(c.puddle.r, c.puddle.r, 0.04, 18), M.water, c.puddle.x, y0 + 0.04, c.puddle.z, false);
  // A yellow excavator, parked here since the groundbreaking ceremony.
  const ex = new THREE.Group();
  ex.position.set(p.minX + 12, y0, p.minZ + 10);
  ex.rotation.y = 0.6;
  parent.add(ex);
  mesh(ex, box(4, 1, 2.4), M.darkMetal, 0, 0.5, 0);
  mesh(ex, box(3, 1.6, 2.2), M.yellow, 0, 1.8, 0);
  mesh(ex, box(1.4, 1.4, 1.2), M.glass, -0.6, 3.1, 0.4);
  const arm = mesh(ex, box(4.5, 0.5, 0.5), M.yellow, 3, 3, 0);
  arm.rotation.z = 0.5;
  mesh(ex, box(0.9, 0.9, 1.1), M.darkMetal, 5, 1.6, 0);
  // The billboard: the tallest pizza tower in the Middle East. Coming soon.
  const b = c.billboard;
  const art = canvasTexture(1024, 512, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, '#7cc6ff'); grad.addColorStop(1, '#f7e7c4');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e9a23b'; g.beginPath(); g.moveTo(170, 470); g.lineTo(250, 40); g.lineTo(330, 470); g.closePath(); g.fill();
    g.fillStyle = '#c0392b'; for (const [x, y] of [[245, 150], [270, 260], [225, 330], [265, 400]]) { g.beginPath(); g.arc(x, y, 18, 0, 7); g.fill(); }
    g.fillStyle = '#1d3557'; g.textAlign = 'center'; g.direction = 'rtl'; g.textBaseline = 'middle';
    g.font = `900 64px ${HEBREW_FONT}`; g.fillText(HE.world.pizzaTitle, 660, 150);
    g.font = `700 40px ${HEBREW_FONT}`; g.fillText(HE.world.pizzaSub, 660, 270);
    g.fillStyle = '#b3261e'; g.font = `800 44px ${HEBREW_FONT}`; g.fillText(HE.world.pizzaDate, 660, 380);
  });
  for (const o of [-2.6, 2.6]) mesh(parent, box(0.2, 7, 0.2), M.darkMetal, b.x + o, 3.5, b.z);
  mesh(parent, box(7, 3.6, 0.12), [M.metal, M.metal, M.metal, M.metal, lam({ map: art }), M.metal], b.x, 5.2, b.z);
}

function buildHighwaySign(parent, s, M) {
  const tex = textTexture({ w: 768, h: 256, bg: '#0b6e3a', fg: '#ffffff', border: '#ffffff', lines: HE.world[s.text].map((t, i) => ({ text: t, size: i ? 46 : 70, y: i ? 0.72 : 0.36 })) });
  const g = new THREE.Group();
  g.position.set(s.x, 0, s.z);
  g.rotation.y = -s.angle;
  parent.add(g);
  for (const o of [-2.6, 2.6]) mesh(g, box(0.18, 5.4, 0.18), M.metal, 0, 2.7, o);
  mesh(g, box(0.1, 2, 6), [M.metal, lam({ map: tex }), M.metal, M.metal, M.metal, M.metal], -0.05, 4.6, 0); // faces traffic heading east
}

function buildDesertProps(chunks, layout, M) {
  const pr = layout.props;
  const inst = (parts, list, layer = 'far') => chunks.each(list, (it) => it, layer, (g, batch) => instanceModel(g, parts, batch));
  const rock = lam({ color: '#a88763', flatShading: true });
  inst([{ geo: new THREE.IcosahedronGeometry(1, 0), mat: rock, local: local(0, 0.35, 0, 0, 0, 0, 1, 0.7, 1) }], pr.rocks);
  inst([
    { geo: new THREE.CylinderGeometry(0.14, 0.22, 2.6, 6), mat: M.trunk, local: local(0, 1.3, 0, 0, 0, 0.12) },
    { geo: new THREE.CylinderGeometry(2.6, 1.6, 0.7, 7), mat: lam({ color: '#7a8f3a', flatShading: true }), local: local(0.2, 2.8, 0) },
  ], pr.acacias);
  const hole = lam({ color: '#1a1410' });
  inst([
    { geo: new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2), mat: hole, cast: false, local: local(0, 0.03, 0) },
    { geo: new THREE.TorusGeometry(1.05, 0.18, 5, 18).rotateX(Math.PI / 2), mat: M.dirtTex, local: local(0, 0.05, 0, 0, 0, 0, 1, 0.6, 1) },
  ], layout.sinkholes.map((s) => ({ x: s.x, z: s.z, s: s.r })));
  const warn = canvasTexture(256, 256, (g, w) => {
    g.fillStyle = '#f2c230'; g.strokeStyle = '#1b1b1b'; g.lineWidth = 14;
    g.beginPath(); g.moveTo(w / 2, 18); g.lineTo(w - 14, w - 24); g.lineTo(14, w - 24); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#1b1b1b'; g.textAlign = 'center'; g.direction = 'rtl'; g.font = `800 44px ${HEBREW_FONT}`; g.fillText(HE.world.sinkhole, w / 2, w * 0.72);
  });
  inst([
    { geo: new THREE.CylinderGeometry(0.05, 0.05, 2, 5), mat: M.metal, local: local(0, 1, 0) },
    { geo: new THREE.PlaneGeometry(1.1, 1.1), mat: lam({ map: warn, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }), local: local(0, 2.2, 0, 0, Math.PI / 2, 0) },
  ], pr.warnSigns, 'near');
  const dune = lam({ color: '#e0c48c', flatShading: true });
  inst([{ geo: new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat: dune, cast: false }],
    layout.dunes.map((d) => ({ x: d.x, z: d.z, y: -0.05, sx: d.rx, sy: d.h, sz: d.rz })));
}

/** Every body of water: the seabed and surface over its drawn area, and shore walls where it meets land. */
function buildSea(root, layout, M) {
  const looks = { deadSea: M.deadSea, sea: M.water, mud: M.mud };
  for (const w of layout.water) {
    const v = w.view ?? w, bedY = w.bedY ?? -2.5, wd = v.maxX - v.minX, dd = v.maxZ - v.minZ, cx = (v.minX + v.maxX) / 2, cz = (v.minZ + v.maxZ) / 2;
    const plane = (y, mat, tile) => {
      const geo = new THREE.PlaneGeometry(wd, dd).rotateX(-Math.PI / 2), uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * wd) / tile, (uv.getY(i) * dd) / tile); // world-sized wave tiles
      const m = mesh(root, geo, mat, cx, y, cz, false); m.receiveShadow = true;
    };
    plane(bedY, w.look === 'mud' ? M.mudTex : M.seabed, 9);
    plane(w.level, M.seas?.[w.key] ?? looks[w.look ?? (w.salty ? 'deadSea' : 'sea')] ?? M.water, 34);
    // Shore walls where the water meets land (not where it meets another sea or the map edge).
    const B = layout.bounds, t = 0.6, seg = 10, walls = [];
    const wet = (x, z) => x < B.minX || x > B.maxX || z < B.minZ || z > B.maxZ || layout.water.some((o) => o !== w && x >= o.minX && x <= o.maxX && z >= o.minZ && z <= o.maxZ);
    for (const [axis, at, out] of [['z', w.minX, -1], ['z', w.maxX, 1], ['x', w.minZ, -1], ['x', w.maxZ, 1]]) {
      const [a0, a1] = axis === 'z' ? [w.minZ, w.maxZ] : [w.minX, w.maxX];
      for (let a = a0; a < a1; a += seg) {
        const b = Math.min(a1, a + seg), m = (a + b) / 2, px = axis === 'z' ? at + out : m, pz = axis === 'z' ? m : at + out;
        if (wet(px, pz)) continue;
        walls.push(axis === 'z'
          ? { minX: at + (out < 0 ? -t : 0), maxX: at + (out < 0 ? 0 : t), minZ: a, maxZ: b, minY: bedY, maxY: 0.15 }
          : { minX: a, maxX: b, minZ: at + (out < 0 ? -t : 0), maxZ: at + (out < 0 ? 0 : t), minY: bedY, maxY: 0.15 });
      }
    }
    const wm = boxMesh(walls, w.look === 'mud' ? M.mudTex : M.sand, { uSize: 4, vSize: 4 }, { cast: false, receive: true });
    if (wm) root.add(wm);
  }
  // Salt pillars along the Dead Sea shore.
  const ds = layout.water.find((b) => b.key === 'deadSea');
  if (!ds) return;
  const pillars = [];
  for (let k = 0; k < 24; k++) pillars.push({ x: ds.minX + 3 + ((k * 37) % 40), z: ds.minZ + 8 + k * 15, y: ds.bedY ?? -2.5, s: 0.6 + ((k * 13) % 7) / 6 });
  instanceModel(root, [{ geo: new THREE.ConeGeometry(0.8, 3.6, 6).translate(0, 1.8, 0), mat: lam({ color: '#f6f4ee', flatShading: true }) }], pillars);
}