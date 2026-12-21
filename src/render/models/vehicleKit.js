// @ts-check
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DESIGNS } from '../../data/vehicleDesigns.js';

/**
 * Builds a design's geometry (data/vehicleDesigns.js) once, merged by material, faces +X, origin on the ground:
 * - paint: the body (side profile with real wheel arches, extruded with rounded edges), roof, pillars, mirror shells, spoiler;
 * - glass: the glasshouse (windshield, side windows and rear glass in one tinted shell), or the van's / bus's window bands;
 * - trim: vertex-colored plastic and chrome (bumpers, grille, sills, arch liners, door seams, handles, roof rails, mirror glass);
 * - head / tail: the light lenses; plates: the yellow Israeli plates; wheel: tire + rim + hub.
 */

const B = 0.05; // edge rounding
const C = { dark: '#16181b', plastic: '#2b2e33', chrome: '#c9ccd0', liner: '#0c0c0d', seam: '#1a1c1f', tire: '#151515', rim: '#b8bcc2', hub: '#3a3d42', plate: '#f5cc16' };

/** Paint a geometry one color and keep only position / normal / color (so everything merges). */
export function tint(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
/** A box placed and rotated (rz pitches it along the car, ry turns it). */
function box(w, h, d, x, y, z, color = '#ffffff', rz = 0, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, rz)), _s));
  return tint(g, color);
}
/** A bar from (x0, y0) to (x1, y1) in the side view, at depth z. */
function bar(x0, y0, x1, y1, thick, depth, z, color) {
  return box(Math.hypot(x1 - x0, y1 - y0), thick, depth, (x0 + x1) / 2, (y0 + y1) / 2, z, color, Math.atan2(y1 - y0, x1 - x0));
}
/** Extrude a side-view shape across the car, centered, with rounded edges. */
function extrude(points, width, color, bevel = B) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.01, width - 2 * bevel), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -(width - 2 * bevel) / 2);
  return tint(g, color);
}
const merge = (list) => /** @type {THREE.BufferGeometry} */ (mergeGeometries(list.filter(Boolean)));

/** The body's top line, rear to front. @param {import('../../data/vehicleDesigns.js').Design} D */
function topLine(D) {
  const L2 = D.L / 2;
  if (D.kind === 'bus') return [[-L2, D.gc + 0.16], [-L2, D.H - 0.12], [-L2 + 0.12, D.H], [L2 - 0.22, D.H], [L2, D.H - 0.28], [L2, D.gc + 0.14]];
  if (D.kind === 'van') return [[-L2, D.gc + 0.16], [-L2, D.H - 0.08], [-L2 + 0.1, D.H], [D.rf, D.H], [D.ws, D.belt], [D.ws + 0.1, D.hood], [L2 - 0.14, D.nose + 0.05], [L2, D.nose - 0.06], [L2, D.gc + 0.14]];
  return [[-L2, D.gc + 0.16], [-L2, D.tail], [-L2 + 0.14, D.deck], [D.rg, D.deck], [D.ws, D.belt], [D.ws + 0.14, D.hood], [L2 - 0.22, D.nose + 0.08], [L2 - 0.04, D.nose], [L2, D.nose - 0.1], [L2, D.gc + 0.14]];
}
/** Height of a polyline at x. */
function heightAt(line, x) {
  for (let i = 0; i < line.length - 1; i++) {
    const [x0, y0] = line[i], [x1, y1] = line[i + 1];
    if (x >= Math.min(x0, x1) && x <= Math.max(x0, x1) && x1 !== x0) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return line[line.length - 1][1];
}

/** Axle positions and the arch radius each one gets (never through the hood). @param {any} D */
export function axles(D) {
  const top = topLine(D), xs = [D.axle + D.wb / 2, D.axle - D.wb / 2];
  return xs.map((x) => ({ x, r: Math.min(D.wr + 0.08, heightAt(top, x) - D.wr - 0.08) }));
}

/** The side profile: front bumper → under the front arch → under the rear arch → up the back → along the top. */
function profile(D) {
  const L2 = D.L / 2, top = topLine(D), pts = [[L2 - 0.1, D.gc]];
  for (const a of axles(D)) {
    pts.push([a.x + a.r, D.gc]);
    for (let k = 0; k <= 12; k++) { const t = (k / 12) * Math.PI; pts.push([a.x + Math.cos(t) * a.r, D.wr + Math.sin(t) * a.r]); }
    pts.push([a.x - a.r, D.gc]);
  }
  pts.push([-L2 + 0.1, D.gc], ...top);
  return pts;
}

const CACHE = new Map();
/** Every part of one design, built once. @param {string} id */
export function designGeometry(id) {
  if (CACHE.has(id)) return CACHE.get(id);
  const D = DESIGNS[id], L2 = D.L / 2, W2 = D.W / 2, cw = D.W * D.cab, white = '#ffffff';
  const paint = [extrude(profile(D), D.W, white)], glass = [], trim = [], head = [], tail = [];
  const ax = axles(D);
  // Arch liners and the floor pan: the arches are dark inside, never see-through.
  for (const a of ax) {
    const liner = new THREE.CylinderGeometry(a.r - 0.02, a.r - 0.02, D.W - 0.52, 14).rotateX(Math.PI / 2).translate(a.x, D.wr, 0);
    trim.push(tint(liner, C.liner));
  }
  trim.push(box(D.wb - 0.4, 0.22, D.W - 0.3, D.axle, D.gc + 0.1, 0, C.liner));
  if (D.kind === 'car') carParts(D, paint, glass, trim, cw);
  else if (D.kind === 'van') vanParts(D, glass, trim);
  else busParts(D, glass, trim);
  // Bumpers, grille, lights, plates (front +x, back −x).
  const bumperH = D.kind === 'bus' ? 0.34 : 0.24;
  trim.push(box(0.16, bumperH, D.W * 0.97, L2 + 0.01, D.gc + 0.14, 0, C.plastic), box(0.16, bumperH, D.W * 0.97, -L2 - 0.01, D.gc + 0.16, 0, C.plastic));
  const gH = { wide: 0.16, slot: 0.07, tall: 0.3 }[D.grille], gy = D.kind === 'bus' ? D.gc + 0.5 : D.nose - 0.12 - gH / 2;
  trim.push(box(0.05, gH, D.W * (D.grille === 'tall' ? 0.56 : 0.48), L2 + 0.04, gy, 0, C.dark));
  const hy = D.kind === 'bus' ? D.gc + 0.62 : D.nose - 0.13, hw = { slim: [0.09, 0.44], square: [0.15, 0.36], round: [0.16, 0.2], tall: [0.24, 0.24] }[D.head];
  for (const s of [-1, 1]) head.push(box(0.06, hw[0], hw[1], L2 + 0.03, hy, s * (W2 - 0.08 - hw[1] / 2), white, 0, -s * 0.12));
  const ty = D.tail - (D.kind === 'car' ? 0.1 : 0.5);
  if (D.tailLight === 'strip') tail.push(box(0.05, 0.07, D.W * 0.86, -L2 - 0.03, ty, 0, white));
  for (const s of [-1, 1]) {
    if (D.tailLight === 'vertical') tail.push(box(0.06, D.kind === 'car' ? 0.3 : 0.5, 0.14, -L2 - 0.03, ty - 0.1, s * (W2 - 0.12), white));
    else tail.push(box(0.06, 0.13, 0.46, -L2 - 0.03, ty, s * (W2 - 0.3), white, 0, s * 0.12));
  }
  // Plates keep their UVs (the yellow plate texture); the back one is turned to face back.
  const plates = merge([
    new THREE.BoxGeometry(0.02, 0.11, 0.52).translate(L2 + 0.1, D.gc + 0.26, 0),
    new THREE.BoxGeometry(0.02, 0.11, 0.52).rotateY(Math.PI).translate(-L2 - 0.1, D.gc + 0.42, 0),
  ]);
  // Mirrors: a shell on a stalk by the windshield's foot, the glass facing back.
  const mx = D.kind === 'car' ? D.ws - 0.08 : D.ws - 0.35, my = D.belt + (D.kind === 'car' ? 0.12 : 0.35);
  for (const s of [-1, 1]) {
    paint.push(box(0.14, 0.12, 0.2, mx, my, s * (W2 + 0.14)));
    trim.push(box(0.1, 0.04, 0.16, mx + 0.02, my - 0.04, s * (W2 + 0.04), C.dark), box(0.01, 0.09, 0.16, mx - 0.071, my, s * (W2 + 0.14), C.chrome));
  }
  const geo = { paint: merge(paint), glass: merge(glass), trim: merge(trim), head: merge(head), tail: merge(tail), plates, wheel: wheelGeometry(D.wr, D.kind === 'bus' ? 0.3 : 0.22), axles: ax };
  CACHE.set(id, geo);
  return geo;
}

/** A car's glasshouse, pillars, roof, door seams, handles, sills, roof rails and spoiler. */
function carParts(D, paint, glass, trim, cw) {
  const L2 = D.L / 2, W2 = D.W / 2, rearY = Math.max(D.deck, D.belt), white = '#ffffff';
  glass.push(extrude([[D.ws, D.belt], [D.rf, D.H], [D.rr, D.H], [D.rg, rearY]], cw, white, 0.04));
  paint.push(box(D.rf - D.rr + 0.06, 0.05, cw + 0.02, (D.rf + D.rr) / 2, D.H + 0.03, 0)); // roof
  const bx = D.rf - (D.rf - D.rr) * (D.rr < -1.3 ? 0.42 : 0.5);
  for (const s of [-1, 1]) {
    const z = s * (cw / 2 + 0.005);
    paint.push(bar(D.ws, D.belt, D.rf, D.H + 0.02, 0.08, 0.05, z), bar(D.rr, D.H + 0.02, D.rg, rearY, 0.13, 0.05, z)); // A + C pillars
    paint.push(box(0.09, D.H - D.belt, 0.05, bx, (D.H + D.belt) / 2, z)); // B pillar
    trim.push(bar(D.rg, rearY + 0.01, D.ws, D.belt + 0.01, 0.025, 0.04, z, C.chrome)); // window line
    const sz = s * (W2 + 0.004);
    for (const x of [D.ws - 0.05, bx, D.rr + 0.1]) trim.push(box(0.012, D.belt - D.gc - 0.3, 0.01, x, (D.belt + D.gc + 0.2) / 2, sz, C.seam)); // door seams
    for (const x of [bx + 0.22, D.rr + 0.3]) trim.push(box(0.16, 0.035, 0.03, x, D.belt - 0.1, s * (W2 + 0.01), C.chrome)); // handles
    trim.push(box(D.wb - 2 * (D.wr + 0.1), 0.09, 0.05, D.axle, D.gc + 0.06, s * (W2 - 0.01), C.plastic)); // sill
    if (D.rails) trim.push(box(D.rf - D.rr - 0.2, 0.05, 0.05, (D.rf + D.rr) / 2, D.H + 0.08, s * (cw / 2 - 0.08), C.dark));
  }
  // A roof spoiler over a steep tailgate (hatch, SUV), a lip on the trunk of a coupe.
  const steep = D.rg < -L2 + 0.6;
  if (D.spoiler) paint.push(steep ? box(0.26, 0.05, cw * 0.94, D.rr - 0.06, D.H + 0.02, 0) : box(0.22, 0.05, D.W * 0.8, -L2 + 0.2, D.deck + 0.06, 0));
}

/** The van's windshield, cab windows, sliding-door and back-door seams. */
function vanParts(D, glass, trim) {
  const L2 = D.L / 2, W2 = D.W / 2;
  glass.push(bar(D.ws + 0.02, D.belt + 0.04, D.rf + 0.03, D.H - 0.12, 0.05, D.W * 0.9, 0, '#ffffff'));
  for (const s of [-1, 1]) {
    glass.push(box(D.ws - D.rf + 0.55, D.H - D.belt - 0.45, 0.03, D.rf + 0.12, (D.H + D.belt) / 2 - 0.1, s * (W2 + 0.006)));
    trim.push(box(0.012, D.H - D.gc - 0.4, 0.01, D.rf - 0.55, (D.H + D.gc) / 2, s * (W2 + 0.004), C.seam));
    trim.push(box(0.012, D.H - D.gc - 0.4, 0.01, D.rf - 1.75, (D.H + D.gc) / 2, s * (W2 + 0.004), C.seam));
    trim.push(box(D.L - 0.6, 0.06, 0.03, 0, D.gc + 0.32, s * (W2 + 0.005), C.plastic)); // rub strip
  }
  trim.push(box(0.01, D.H - D.gc - 0.4, 0.012, -L2 - 0.004, (D.H + D.gc) / 2, 0, C.seam)); // back doors
  glass.push(box(0.03, 0.5, D.W * 0.7, -L2 - 0.006, D.H - 0.5, 0));
}

/** The bus's window band, windshield, doors (on the right, +z) and the green livery skirt. */
function busParts(D, glass, trim) {
  const L2 = D.L / 2, W2 = D.W / 2, wy = (D.belt + D.H - 0.35) / 2, wh = D.H - 0.35 - D.belt;
  glass.push(box(0.05, D.H - D.belt - 0.15, D.W * 0.9, L2 + 0.006, (D.H + D.belt) / 2 - 0.05, 0), box(0.04, wh * 0.7, D.W * 0.8, -L2 - 0.006, wy + 0.2, 0));
  for (const s of [-1, 1]) glass.push(box(D.L - 1.4, wh, 0.03, -0.25, wy, s * (W2 + 0.006)));
  for (const [x0, x1] of [[L2 - 1.55, L2 - 0.5], [-0.6, 0.6]]) glass.push(box(x1 - x0, D.H - D.gc - 0.55, 0.04, (x0 + x1) / 2, (D.H + D.gc) / 2 - 0.12, W2 + 0.012));
  const ax = axles(D), spans = [[-L2 + 0.1, ax[1].x - ax[1].r - 0.05], [ax[1].x + ax[1].r + 0.05, ax[0].x - ax[0].r - 0.05], [ax[0].x + ax[0].r + 0.05, L2 - 0.1]];
  for (const s of [-1, 1]) for (const [a, b] of spans) trim.push(box(b - a, 0.5, 0.02, (a + b) / 2, D.gc + 0.62, s * (W2 + 0.006), '#1f7a3a'));
  for (const s of [-1, 1]) trim.push(box(D.L - 0.3, 0.1, 0.02, 0, D.belt - 0.06, s * (W2 + 0.006), '#2fa84f'));
}

const WHEELS = new Map();
/** Tire + rim + hub in one vertex-colored geometry, axle along z. */
export function wheelGeometry(r, w) {
  const k = `${r}:${w}`;
  if (!WHEELS.has(k)) {
    WHEELS.set(k, merge([
      tint(new THREE.CylinderGeometry(r, r, w, 18), C.tire),
      tint(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.01, 10), C.rim),
      tint(new THREE.CylinderGeometry(r * 0.16, r * 0.16, w + 0.03, 8), C.hub),
    ]).rotateX(Math.PI / 2));
  }
  return WHEELS.get(k);
}
