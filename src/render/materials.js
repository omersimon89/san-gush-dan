// @ts-check
import * as THREE from 'three';
import { roofTexture, markingTexture, sandTexture, waterNormalTexture, animate, makeCanvas, toTex, grain, blotches } from './textures.js';
import { surface } from './pbrSurfaces.js';
import { facadeMaterial, glassTowerMaterial } from './facades.js';
import { registerDusk } from './dusk.js';
import { GRAPHICS } from '../data/graphics.js';
import { mulberry32 } from '../core/Random.js';

/** Shared materials and procedural canvas textures. Create once, reuse everywhere. */

export const BUILDING_COLORS = ['#f6f2ea', '#ede3d0', '#f8f3e8', '#eadcc4', '#f1e8d8', '#e6d8c0', '#f4e5c8'];
export const HEBREW_FONT = 'Rubik, Heebo, Assistant, "Segoe UI", Arial, sans-serif';

/**
 * @param {number} w @param {number} h
 * @param {(g: CanvasRenderingContext2D, w: number, h: number) => void} draw
 * @param {{repeat?: boolean}} [opts]
 */
export function canvasTexture(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(/** @type {CanvasRenderingContext2D} */ (c.getContext('2d')), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (opts.repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * A sign/plate texture with right-to-left Hebrew lines.
 * @param {{w:number, h:number, bg:string, fg:string, border?:string, lines:{text:string, size:number, y:number}[]}} o
 */
export function textTexture(o) {
  return canvasTexture(o.w, o.h, (g, w, h) => {
    g.fillStyle = o.bg; g.fillRect(0, 0, w, h);
    if (o.border) { g.strokeStyle = o.border; g.lineWidth = Math.max(4, h * 0.06); g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, w - g.lineWidth, h - g.lineWidth); }
    g.fillStyle = o.fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    for (const l of o.lines) {
      let size = l.size;
      g.font = `700 ${size}px ${HEBREW_FONT}`;
      const fit = w * 0.88;
      const width = g.measureText(l.text).width;
      if (width > fit) { size = Math.floor((size * fit) / width); g.font = `700 ${size}px ${HEBREW_FONT}`; }
      g.fillText(l.text, w / 2, l.y * h);
    }
  });
}

/** Scale a BoxGeometry's UVs so textures tile in world units (uSize × vSize meters per repeat). */
export function setBoxWorldUV(geo, w, h, d, uSize, vSize) {
  const uv = geo.attributes.uv;
  const ext = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; // px nx py ny pz nz
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, (uv.getX(i) * ext[f][0]) / uSize, (uv.getY(i) * ext[f][1]) / vSize);
  }
  uv.needsUpdate = true;
  return geo;
}

/** Salt crust: white polygons with grey seams. */
function saltTexture() {
  const S = 128, { c, g } = makeCanvas(S, S), r = mulberry32(42);
  g.fillStyle = '#f3f1ea'; g.fillRect(0, 0, S, S);
  blotches(g, S, S, 10, 'rgba(120,110,90,A)', 6, 20, 0.08, 41);
  g.strokeStyle = 'rgba(150,140,120,0.45)'; g.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) {
    g.beginPath(); let x = r() * S, y = r() * S; g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; g.lineTo(x, y); }
    g.stroke();
  }
  grain(g, S, S, 8, 43);
  return toTex(c);
}

/** Water: PBR surface with drifting wave normals; reflects the sky environment. Geometry UVs are in 14 m tiles. */
function water(color, o = {}) {
  const n = waterNormalTexture();
  animate(n, o.vx ?? 0.018, o.vy ?? 0.011);
  return new THREE.MeshStandardMaterial({
    color, normalMap: n, normalScale: new THREE.Vector2(o.wave ?? 0.45, o.wave ?? 0.45), roughness: o.rough ?? 0.08, metalness: 0.05,
    transparent: true, opacity: o.opacity ?? 0.86, envMapIntensity: GRAPHICS.env.water, emissive: o.emissive ?? '#000000',
  });
}

/** @type {any} */
let cache = null;

/** All shared materials (lazy singleton). */
export function materials() {
  if (cache) return cache;
  const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  const facade = facadeMaterial('block70s');
  const lampHead = registerDusk(new THREE.MeshLambertMaterial({ color: '#fff6d0', emissive: '#ffe2a0' }), GRAPHICS.dusk.lampsNoon, GRAPHICS.dusk.lamps);
  const sea = water('#1f6f9e');
  cache = {
    // The core world surfaces: one cached PBR material each (render/pbrSurfaces.js; local overrides in assets/textures/).
    asphalt: surface('asphalt'),
    outerGround: lam('#d9c9a3'),
    sidewalk: surface('sidewalk'),
    plaza: surface('plaza'),
    grass: surface('grass'),
    soil: surface('soil'),
    gravel: surface('gravel'),
    jerusalemStone: surface('jerusalemStone'),
    walls: BUILDING_COLORS.map((c) => { const m = facade.clone(); m.vertexColors = false; m.color.set(c); return m; }),
    facade,                                                               // merged buildings: color per vertex
    sand: surface('sand'),
    salt: lam('#ffffff', { map: saltTexture() }),
    seabed: lam('#dfe6dc'),
    dirtTex: lam('#ffffff', { map: sandTexture('#8a6a4a', 61, false) }),
    mudTex: lam('#ffffff', { map: sandTexture('#5b4332', 71, false) }),
    snow: lam('#ffffff', { map: sandTexture('#eef2f6', 81, false) }),
    ice: new THREE.MeshStandardMaterial({ color: '#cfe8f5', emissive: '#1a3040', transparent: true, opacity: 0.92, roughness: 0.15, metalness: 0.1 }),
    mud: new THREE.MeshLambertMaterial({ color: '#6b4e36', emissive: '#1c120a' }),
    glassTower: glassTowerMaterial('#5d8fb3', '#c9d6df'),
    blueGlass: glassTowerMaterial('#2f5f9e', '#1b2c45'),
    mall: lam('#e9e4d8'),
    /** The seas, each its own color: the Mediterranean, the Kinneret, the Dead Sea, the Red Sea. */
    seas: {
      med: sea, haifaBay: sea,
      kinneret: water('#3d8c96', { vx: 0.01, vy: 0.008, wave: 0.4 }),
      redSea: water('#1a8fb5', { vx: 0.014, vy: -0.01, wave: 0.5 }),
      deadSea: water('#6fd0c4', { vx: 0.006, vy: 0.004, wave: 0.22, opacity: 0.9, emissive: '#0c3a38', rough: 0.12 }),
    },
    deadSea: null,
    flood: new THREE.MeshLambertMaterial({ color: '#8a7a55', emissive: '#2a2416', transparent: true, opacity: 0.82, depthWrite: false }),
    roof: lam('#ffffff', { map: roofTexture() }),
    white: lam('#f5f5f2'),
    plastic: lam('#fbfbf8'),
    concrete: lam('#a9a59c'),
    darkConcrete: lam('#77736c'),
    marking: lam('#ffffff', { map: markingTexture() }),
    curb: lam('#ffffff'),
    glass: new THREE.MeshStandardMaterial({ color: '#2d3d4e', roughness: 0.1, metalness: 0.3, envMapIntensity: GRAPHICS.env.glass }),
    metal: lam('#8b9096'),
    darkMetal: lam('#3a3d42'),
    black: lam('#1e1e1e'),
    wood: lam('#9a6a3c'),
    trunk: lam('#7a5a3a', { flatShading: true }),
    leaf: lam('#4f8f3a', { flatShading: true }),
    leaf2: lam('#68a845', { flatShading: true }),
    palmLeaf: lam('#3f8a3a', { flatShading: true }),
    orange: lam('#ff7417'),
    red: lam('#d62828'),
    yellow: lam('#f2c230'),
    blue: lam('#1d70b8'),
    green: lam('#2f6b4f'),
    umbrella: lam('#e8553e', { flatShading: true }),
    solarPanel: new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.25, metalness: 0.4 }),
    dirt: lam('#6b5440'),
    water: water('#4fb3e0', { opacity: 0.85 }),
    lampHead,
  };
  cache.deadSea = cache.seas.deadSea;
  return cache;
}
