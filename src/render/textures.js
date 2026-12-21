// @ts-check
import * as THREE from 'three';
import { mulberry32 } from '../core/Random.js';

/**
 * Procedural canvas textures for the ground and the roads: asphalt (grain, repair patches, cracks, oil stains),
 * Israeli concrete pavers, stone plaza tiles, a painted roof, worn road paint, grass, sand ripples, a rock detail
 * map for the hills, an animated water normal map and a contact-shadow blob. Each "set" returns a color map plus
 * roughness / bump maps drawn from the same features. All tile seamlessly (features wrap around the edges).
 */

/** @param {number} w @param {number} h */
export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return { c, g: /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')) };
}

/** @param {HTMLCanvasElement} c @param {boolean} [srgb] color data (true) or a data map (roughness / bump / normal) */
export function toTex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Per-pixel grain: each pixel brighter or darker by up to `amp` (0..255). */
export function grain(g, w, h, amp, seed) {
  const img = g.getImageData(0, 0, w, h), d = img.data, r = mulberry32(seed);
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 2 * amp; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
}

/** Draw `fn(x, y)` at a point and at its wrapped copies so the texture tiles. */
export function wrap(w, h, x, y, fn) {
  for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) fn(x + dx, y + dy);
}

/** Soft blotches of a color (large-scale tone variation). */
export function blotches(g, w, h, n, color, rMin, rMax, alpha, seed) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad = rMin + r() * (rMax - rMin), a = alpha * (0.4 + r() * 0.6);
    wrap(w, h, x, y, (px, py) => {
      const grd = g.createRadialGradient(px, py, 0, px, py, rad);
      grd.addColorStop(0, color.replace('A', String(a))); grd.addColorStop(1, color.replace('A', '0'));
      g.fillStyle = grd; g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    });
  }
}

/** A random crack polyline (shared by the color, roughness and bump layers). */
function crackPath(r, w, h) {
  const pts = [[r() * w, r() * h]];
  for (let k = 0; k < 7; k++) { const [x, y] = pts[pts.length - 1]; pts.push([x + (r() - 0.5) * 70, y + (r() - 0.5) * 70]); }
  return pts;
}
function stroke(g, w, h, pts, style, width) {
  g.strokeStyle = style; g.lineWidth = width;
  for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy))); g.stroke();
  }
}

/** Three layers drawn together: color, roughness (white = rough), bump (white = high). */
function layers(size) {
  const col = makeCanvas(size, size), rough = makeCanvas(size, size), bump = makeCanvas(size, size);
  return { col, rough, bump, done: () => ({ map: toTex(col.c), roughnessMap: toTex(rough.c, false), bumpMap: toTex(bump.c, false) }) };
}

/** Asphalt: covers 8 m. */
export function asphaltSet() {
  const S = 512, L = layers(S), { g } = L.col, r = mulberry32(5);
  g.fillStyle = '#58585a'; g.fillRect(0, 0, S, S);
  L.rough.g.fillStyle = '#e0e0e0'; L.rough.g.fillRect(0, 0, S, S);
  L.bump.g.fillStyle = '#808080'; L.bump.g.fillRect(0, 0, S, S);
  blotches(g, S, S, 40, 'rgba(30,32,36,A)', 20, 70, 0.25, 6);
  blotches(g, S, S, 25, 'rgba(120,120,115,A)', 20, 60, 0.12, 7);
  for (let i = 0; i < 1; i++) { // a repair patch: fresher, darker, smoother
    const x = r() * S, y = r() * S, pw = 60 + r() * 120, ph = 40 + r() * 90;
    wrap(S, S, x, y, (px, py) => {
      g.fillStyle = 'rgba(38,40,44,0.22)'; g.fillRect(px, py, pw, ph);
      L.rough.g.fillStyle = '#c4c4c4'; L.rough.g.fillRect(px, py, pw, ph);
      L.bump.g.strokeStyle = '#747474'; L.bump.g.lineWidth = 1.5; L.bump.g.strokeRect(px, py, pw, ph);
    });
  }
  for (let i = 0; i < 4; i++) { // oil stains: dark and slick
    const x = r() * S, y = r() * S, rad = 12 + r() * 22;
    wrap(S, S, x, y, (px, py) => {
      const grd = g.createRadialGradient(px, py, 0, px, py, rad);
      grd.addColorStop(0, 'rgba(15,15,18,0.45)'); grd.addColorStop(1, 'rgba(15,15,18,0)');
      g.fillStyle = grd; g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      L.rough.g.fillStyle = 'rgba(120,120,120,0.6)'; L.rough.g.beginPath(); L.rough.g.arc(px, py, rad * 0.7, 0, 7); L.rough.g.fill();
    });
  }
  for (let i = 0; i < 3; i++) {
    const p = crackPath(r, S, S);
    stroke(g, S, S, p, 'rgba(18,18,20,0.35)', 1.2);
    stroke(L.bump.g, S, S, p, '#3a3a3a', 2.2);
    stroke(L.rough.g, S, S, p, '#ffffff', 2);
  }
  for (let i = 0; i < 3; i++) { // tar snakes: sealed cracks, black, a little glossy and raised
    const p = crackPath(r, S, S);
    stroke(g, S, S, p, 'rgba(10,10,12,0.5)', 3.2);
    stroke(L.rough.g, S, S, p, '#8a8a8a', 3.2);
    stroke(L.bump.g, S, S, p, '#9c9c9c', 3);
  }
  grain(g, S, S, 26, 11);
  const r2 = mulberry32(12); // pale aggregate stones
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(200,200,195,${0.15 + r2() * 0.3})`; g.fillRect(r2() * S, r2() * S, 1 + r2() * 1.5, 1 + r2() * 1.5); }
  grain(L.bump.g, S, S, 40, 13);
  grain(L.rough.g, S, S, 18, 14);
  return L.done();
}

/** Israeli gray concrete pavers (running bond, the odd darker one). Covers 2 m. */
export function paverSet() {
  const S = 256, L = layers(S), r = mulberry32(31), pw = 32, ph = 16;
  L.rough.g.fillStyle = '#d8d8d8'; L.rough.g.fillRect(0, 0, S, S);
  L.bump.g.fillStyle = '#5a5a5a'; L.bump.g.fillRect(0, 0, S, S);
  L.col.g.fillStyle = '#8f8a80'; L.col.g.fillRect(0, 0, S, S);
  for (let row = 0; row < S / ph; row++) for (let k = -1; k < S / pw; k++) {
    const x = k * pw + (row % 2 ? pw / 2 : 0), y = row * ph, t = r();
    const v = t < 0.04 ? [160, 140, 122] : [176 + r() * 14, 172 + r() * 13, 164 + r() * 12];
    L.col.g.fillStyle = `rgb(${v[0] | 0},${v[1] | 0},${v[2] | 0})`; L.col.g.fillRect(x + 1, y + 1, pw - 2, ph - 2);
    L.bump.g.fillStyle = '#9a9a9a'; L.bump.g.fillRect(x + 1.5, y + 1.5, pw - 3, ph - 3);
  }
  blotches(L.col.g, S, S, 10, 'rgba(70,60,50,A)', 10, 40, 0.12, 32);
  grain(L.col.g, S, S, 14, 33);
  return L.done();
}

/** Pale stone plaza tiles (Jerusalem-stone beige). Covers 4 m. */
export function plazaSet() {
  const S = 256, L = layers(S), r = mulberry32(41), t = 64;
  L.rough.g.fillStyle = '#c8c8c8'; L.rough.g.fillRect(0, 0, S, S);
  L.bump.g.fillStyle = '#606060'; L.bump.g.fillRect(0, 0, S, S);
  L.col.g.fillStyle = '#b5a68a'; L.col.g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += t) for (let x = 0; x < S; x += t) {
    const k = r() * 20;
    L.col.g.fillStyle = `rgb(${(222 + k) | 0},${(208 + k) | 0},${(178 + k * 0.8) | 0})`; L.col.g.fillRect(x + 1.5, y + 1.5, t - 3, t - 3);
    L.bump.g.fillStyle = '#a0a0a0'; L.bump.g.fillRect(x + 2, y + 2, t - 4, t - 4);
  }
  blotches(L.col.g, S, S, 14, 'rgba(120,95,60,A)', 10, 40, 0.1, 42);
  grain(L.col.g, S, S, 12, 43);
  return L.done();
}

/** A flat roof: whitewashed waterproofing with seams and patches. Covers 4 m. */
export function roofTexture() {
  const S = 256, { c, g } = makeCanvas(S, S);
  g.fillStyle = '#d7d3ca'; g.fillRect(0, 0, S, S);
  blotches(g, S, S, 18, 'rgba(110,100,85,A)', 15, 50, 0.22, 51);
  g.strokeStyle = 'rgba(90,85,75,0.35)'; g.lineWidth = 2;
  for (let y = 0; y < S; y += 64) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(S, y + 0.5); g.stroke(); }
  grain(g, S, S, 16, 52);
  return toTex(c);
}

/** Road paint: white with worn, see-through spots. */
export function markingTexture() {
  const S = 128, { c, g } = makeCanvas(S, S);
  g.fillStyle = '#f2f0e8'; g.fillRect(0, 0, S, S);
  blotches(g, S, S, 14, 'rgba(90,92,96,A)', 4, 14, 0.5, 61);
  grain(g, S, S, 18, 62);
  return toTex(c);
}

/** Lawn with darker clumps and the obligatory dry yellow patches. Covers 5 m. */
export function grassTexture() {
  const S = 256, { c, g } = makeCanvas(S, S), r = mulberry32(21);
  g.fillStyle = '#6f9f46'; g.fillRect(0, 0, S, S);
  blotches(g, S, S, 30, 'rgba(50,90,30,A)', 10, 40, 0.35, 22);
  blotches(g, S, S, 8, 'rgba(190,170,80,A)', 15, 45, 0.3, 23);
  for (let i = 0; i < 2600; i++) {
    const x = r() * S, y = r() * S, l = 2 + r() * 4;
    g.strokeStyle = r() < 0.5 ? 'rgba(40,80,25,0.5)' : 'rgba(150,200,90,0.45)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 2, y - l); g.stroke();
  }
  grain(g, S, S, 14, 24);
  return toTex(c);
}

/** Wind-rippled sand. Covers 9 m. @param {string} base @param {number} seed */
export function sandTexture(base, seed, ripples = true) {
  const S = 256, { c, g } = makeCanvas(S, S);
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  blotches(g, S, S, 20, 'rgba(120,90,50,A)', 15, 50, 0.12, seed);
  if (ripples) {
    for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 2) {
      const v = Math.sin((y + Math.sin((x / S) * Math.PI * 4) * 6) * ((Math.PI * 2 * 16) / S));
      if (v > 0.7) { g.fillStyle = 'rgba(255,245,220,0.06)'; g.fillRect(x, y, 2, 2); } else if (v < -0.7) { g.fillStyle = 'rgba(110,80,40,0.05)'; g.fillRect(x, y, 2, 2); }
    }
  }
  grain(g, S, S, 20, seed + 1);
  return toTex(c);
}

/** Near-white rock / soil detail that multiplies the hills' vertex colors (strata, cracks, grain). Covers 8 m. */
export function rockDetailTexture() {
  const S = 256, { c, g } = makeCanvas(S, S), r = mulberry32(71);
  g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 4 + Math.floor(r() * 10)) { g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.06})`; g.fillRect(0, y, S, 1 + r() * 2); }
  blotches(g, S, S, 26, 'rgba(0,0,0,A)', 8, 36, 0.12, 72);
  for (let i = 0; i < 6; i++) stroke(g, S, S, crackPath(r, S, S), 'rgba(0,0,0,0.18)', 1.2);
  grain(g, S, S, 22, 73);
  return toTex(c);
}

/** Tileable wave normals (integer-frequency sines). Offset over time by `tickTextures`. */
export function waterNormalTexture() {
  const S = 256, { c, g } = makeCanvas(S, S), img = g.createImageData(S, S), r = mulberry32(81);
  const waves = Array.from({ length: 22 }, () => { const kx = Math.round((r() - 0.5) * 36), ky = Math.round((r() - 0.5) * 36) || 3; return { kx, ky, a: (0.5 + r()) / Math.hypot(kx, ky), p: r() * 6.28 }; });
  const hgt = (x, y) => waves.reduce((s, w) => s + w.a * Math.sin(((w.kx * x + w.ky * y) / S) * Math.PI * 2 + w.p), 0);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = hgt(x + 1, y) - hgt(x - 1, y), dy = hgt(x, y + 1) - hgt(x, y - 1);
    const nx = -dx * 14, ny = -dy * 14, l = Math.hypot(nx, ny, 1), i = (y * S + x) * 4;
    img.data[i] = (nx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return toTex(c, false);
}

/** Soft dark ellipse for under cars (alpha in the texture). */
export function blobShadowTexture() {
  const S = 128, { c, g } = makeCanvas(S, S);
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grd.addColorStop(0, 'rgba(0,0,0,0.75)'); grd.addColorStop(0.55, 'rgba(0,0,0,0.45)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Break up a tiling surface: multiply its color by a broad, soft gray noise read at a much larger scale
 * (one extra texture fetch). Clones must copy `onBeforeCompile` / `customProgramCacheKey` (see world/roadDressingModels.js).
 * @param {THREE.Material} mat @param {number} amount ± brightness @param {number} scale macro uv per map uv
 */
export function macroVariation(mat, amount = 0.14, scale = 0.093) {
  const S = 256, { c, g } = makeCanvas(S, S);
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  blotches(g, S, S, 26, 'rgba(0,0,0,A)', 30, 90, 0.35, 91);
  blotches(g, S, S, 22, 'rgba(255,255,255,A)', 30, 90, 0.3, 92);
  const tex = toTex(c, false);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uMacro = { value: tex };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uMacro;')
      .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
  diffuseColor.rgb *= 1.0 + (texture2D(uMacro, vMapUv * ${scale.toFixed(4)}).r - 0.5) * ${(amount * 2).toFixed(3)};
#endif`);
  };
  mat.customProgramCacheKey = () => `macro${amount}/${scale}`;
  return mat;
}

/** Textures whose offset drifts every frame (water). @type {{tex: THREE.Texture, vx: number, vy: number}[]} */
const ANIMATED = [];

/** Make a texture drift (u, v per second). @param {THREE.Texture} tex */
export function animate(tex, vx, vy) { ANIMATED.push({ tex, vx, vy }); return tex; }

/** Advance every drifting texture. @param {number} dt */
export function tickTextures(dt) {
  for (const a of ANIMATED) { a.tex.offset.x = (a.tex.offset.x + a.vx * dt) % 1; a.tex.offset.y = (a.tex.offset.y + a.vy * dt) % 1; }
}
