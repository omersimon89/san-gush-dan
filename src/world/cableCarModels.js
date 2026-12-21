// @ts-check
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lam, mesh, sign } from './newRegionModels.js';
import { HE } from '../ui/strings.he.js';

/**
 * The Hermon cable car's static parts (layout/cableCar.js): the two stations (concrete base, glass hall, roof, the big
 * wheel the rope turns on), the pylons (tapered steel masts, a cross-arm, sheaves for both tracks), the two track ropes
 * sagging between them, the summit's viewing deck with a railing and the name signs. All in the root group (never
 * culled: the line is seen from the slope and the approach) and merged to a few meshes per material.
 * The two cabins move: buildCabin() makes one, and systems/CableCar.js drives them.
 */
const COLORS = { concrete: '#c9c4ba', glass: '#7fb3d5', roof: '#b23a2e', steel: '#9aa3ab', rope: '#2b2b2b', red: '#d62828', deck: '#a07a55', rail: '#4a4f55' };

/** @param {THREE.Object3D} root @param {any} layout @param {(x:number, z:number) => number} ground */
export function buildCableCarModels(root, layout, ground) {
  const C = layout.cableCar;
  if (!C) return;
  const g = new THREE.Group();
  g.name = 'cableCar';
  root.add(g);
  const parts = new Map(), add = (geo, mat, x, y, z, ry = 0) => {
    geo.rotateY(ry); geo.translate(x, y, z);
    if (!parts.has(mat)) parts.set(mat, []);
    parts.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
  };
  const concrete = lam({ color: COLORS.concrete }), glass = lam({ color: COLORS.glass, emissive: '#16354a', transparent: true, opacity: 0.8 });
  const roof = lam({ color: COLORS.roof }), steel = lam({ color: COLORS.steel }), red = lam({ color: COLORS.red });
  const deck = lam({ color: COLORS.deck }), rail = lam({ color: COLORS.rail });
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  // Stations: a concrete plinth from the lowest corner, a glass hall up to the cable, a red roof, the bullwheel.
  for (const [s, an] of [[C.lower, C.anchors[0]], [C.upper, C.anchors[1]]]) {
    const cx = (s.minX + s.maxX) / 2, cz = (s.minZ + s.maxZ) / 2, w = s.maxX - s.minX, d = s.maxZ - s.minZ;
    const hall = an.y - C.hang - C.cabin.h - s.base; // the plinth's top is the docked cabins' floor level
    add(box(w, hall, d), concrete, cx, s.base + hall / 2, cz);
    add(box(w - 0.4, s.h - hall - 0.6, d - 0.4), glass, cx, s.base + hall + (s.h - hall - 0.6) / 2, cz);
    add(box(w + 1.4, 0.6, d + 1.4), roof, cx, s.base + s.h - 0.3, cz);
    const wheel = new THREE.CylinderGeometry(2.6, 2.6, 0.3, 20);
    add(wheel, steel, an.x - (an === C.anchors[0] ? 2.4 : -2.4), an.y + 0.4, an.z);
  }
  // Pylons: a tapered mast, a cross-arm across the line with a sheave over each track, a red cap.
  const across = C.heading + Math.PI / 2;
  for (const p of C.pylons) {
    add(new THREE.CylinderGeometry(0.35, 0.8, p.h + 1, 6), steel, p.x, p.ground - 1 + (p.h + 1) / 2, p.z);
    add(box(0.5, 0.5, 6.6), steel, p.x, p.top + 0.3, p.z, -C.heading);
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.45, 0.45, 0.25, 10), rail, p.x + Math.cos(across) * 2.6 * s, p.top + 0.6, p.z + Math.sin(across) * 2.6 * s);
    add(box(0.7, 0.4, 0.7), red, p.x, p.top + 0.75, p.z);
  }
  // The summit deck: plank boards over the plaza pad, posts and a top rail on its three open sides.
  const D = C.deck;
  const dw = D.maxX - D.minX, dd = D.maxZ - D.minZ, boards = new THREE.PlaneGeometry(dw, dd, Math.ceil(dw), Math.ceil(dd));
  boards.rotateX(-Math.PI / 2);
  const pos = boards.attributes.position; // draped over the summit, 12 cm up
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + (D.minX + D.maxX) / 2, z = pos.getZ(i) + (D.minZ + D.maxZ) / 2;
    pos.setXYZ(i, x, ground(x, z) + 0.12, z);
  }
  boards.computeVertexNormals();
  add(boards, deck, 0, 0, 0);
  const railAt = (x, z) => { add(box(0.1, 1.1, 0.1), rail, x, ground(x, z) + 0.6, z); };
  for (let z = D.minZ; z <= D.maxZ; z += 2) railAt(D.maxX - 0.1, z);
  for (let x = D.minX; x <= D.maxX; x += 2) { railAt(x, D.minZ + 0.1); railAt(x, D.maxZ - 0.1); }
  for (const [x0, z0, x1, z1] of [[D.maxX - 0.1, D.minZ, D.maxX - 0.1, D.maxZ], [D.minX, D.minZ + 0.1, D.maxX, D.minZ + 0.1], [D.minX, D.maxZ - 0.1, D.maxX, D.maxZ - 0.1]]) {
    const len = Math.hypot(x1 - x0, z1 - z0), y = Math.max(ground(x0, z0), ground(x1, z1)) + 1.15;
    add(box(len, 0.08, 0.08), rail, (x0 + x1) / 2, y, (z0 + z1) / 2, -Math.atan2(z1 - z0, x1 - x0));
  }
  for (const [mat, geos] of parts) { const m = mesh(g, mergeGeometries(geos), mat); m.receiveShadow = true; }
  // The two track ropes (thin tubes through the dense cable polylines).
  const ropeMat = lam({ color: COLORS.rope });
  for (const tr of C.tracks) {
    const curve = new THREE.CatmullRomCurve3(tr.map((p) => new THREE.Vector3(p.x, p.y, p.z)));
    const m = mesh(g, new THREE.TubeGeometry(curve, tr.length * 2, 0.07, 4), ropeMat);
    m.castShadow = false;
  }
  // Signs: the station names over the doors, and the summit's sign on the deck.
  const lo = C.lower, up = C.upper, w = HE.world;
  sign(g, w.cableCarSign, lo.minX - 0.05, lo.base + Math.min(lo.h - 2, 6), (lo.minZ + lo.maxZ) / 2, 8, 1.4, Math.PI, '#b23a2e', '#ffffff');
  sign(g, w.cableCarSign, up.maxX + 0.05, up.base + Math.min(up.h - 2, 5), (up.minZ + up.maxZ) / 2, 7, 1.3, 0, '#b23a2e', '#ffffff');
  const [title, sub] = w.summitSign;
  const sx = (D.minX + D.maxX) / 2, sz = D.minZ + 0.6;
  mesh(g, box(0.15, 2.4, 0.15), rail, sx, ground(sx, sz) + 1.2, sz);
  sign(g, title, sx, ground(sx, sz) + 2.8, sz + 0.1, 5, 1.4, Math.PI / 2, '#1d3557', '#ffffff', sub);
}

/** One cabin: its origin is the carriage on the rope; the cabin hangs `hang` below. @param {number} hang @param {{w:number, h:number, d:number}} size */
export function buildCabin(hang, size) {
  const g = new THREE.Group(), red = lam({ color: COLORS.red }), dark = lam({ color: '#2f3337' });
  const glass = lam({ color: '#a9d6f0', emissive: '#1b3a4d', transparent: true, opacity: 0.55 });
  mesh(g, new THREE.BoxGeometry(1.4, 0.4, 0.5), dark, 0, 0, 0); // the carriage on the rope
  mesh(g, new THREE.BoxGeometry(0.12, hang - 0.2, 0.12), dark, 0, -hang / 2, 0); // the hanger
  const y0 = -hang - size.h;
  mesh(g, new THREE.BoxGeometry(size.d, 0.25, size.w), red, 0, y0 + 0.12, 0); // floor
  mesh(g, new THREE.BoxGeometry(size.d, 0.35, size.w), red, 0, y0 + size.h - 0.17, 0); // roof
  mesh(g, new THREE.BoxGeometry(size.d - 0.1, size.h - 0.6, size.w - 0.1), glass, 0, y0 + size.h / 2, 0).castShadow = false;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(g, new THREE.BoxGeometry(0.12, size.h - 0.5, 0.12), red, sx * (size.d / 2 - 0.06), y0 + size.h / 2, sz * (size.w / 2 - 0.06));
  mesh(g, new THREE.BoxGeometry(size.d + 0.04, 0.3, size.w + 0.04), lam({ color: '#f4f4f0' }), 0, y0 + 0.75, 0); // a white band
  return g;
}
