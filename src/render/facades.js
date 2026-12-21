// @ts-check
import * as THREE from 'three';
import { mulberry32 } from '../core/Random.js';
import { makeCanvas, toTex, grain, blotches } from './textures.js';
import { GRAPHICS } from '../data/graphics.js';
import { SURFACES } from '../data/surfaces.js';
import { registerDusk } from './dusk.js';

/**
 * Facade texture sets per building style. Each canvas covers FACADE.u m (4 bays of 3 m) × 4 floors, drawn as
 * color + emissive (windows lit at dusk) + roughness (glass is smooth) + bump. Walls are near-white so the
 * per-building vertex tint shows. Styles (see world/buildingStyles.js for who gets which):
 *  bauhaus   – White City: cream stucco, ribbon windows, a "thermometer" stair window, slab shadow lines
 *  block70s  – 1970s–80s shikun: plaster, roller-shutter boxes (trisim) half down, AC units, concrete bands
 *  modern    – 1990s+ towers: big glazing, glass balcony rails, stone-clad piers
 *  haifaStone– Carmel: pale limestone ashlar, arched windows with keystones, green wooden shutters
 *  brick     – Haifa port / downtown: red brick, steel multi-pane windows, concrete lintels
 *  ochre     – Be'er Sheva: ochre limestone, small deeply recessed windows, sun fins
 *  brutalist – board-formed concrete, deep ribbon windows (campus, civic, shikun blocks)
 */
export const FACADE = { u: 12, floors: 4, size: 512 };

const BAY = 128, FL = 128;

/** A painter over the four layers. */
function painter(seed) {
  const S = FACADE.size, C = makeCanvas(S, S), E = makeCanvas(S, S), R = makeCanvas(S, S), B = makeCanvas(S, S);
  E.g.fillStyle = '#000'; E.g.fillRect(0, 0, S, S);
  R.g.fillStyle = '#e6e6e6'; R.g.fillRect(0, 0, S, S);
  B.g.fillStyle = '#808080'; B.g.fillRect(0, 0, S, S);
  const r = mulberry32(seed);
  const fill = (ctx, x, y, w, h, s) => { ctx.fillStyle = s; ctx.fillRect(x, y, w, h); };
  return {
    r, S,
    /** wall color + grain */
    wall(color, amp = 10) { fill(C.g, 0, 0, S, S, color); blotches(C.g, S, S, 22, 'rgba(90,80,60,A)', 20, 70, 0.08, seed + 1); grain(C.g, S, S, amp, seed + 2); },
    /** a solid painted area @param {number} [rough] 0..255 @param {number} [bump] 0..255 */
    rect(x, y, w, h, color, rough, bump) {
      fill(C.g, x, y, w, h, color);
      if (rough !== undefined) fill(R.g, x, y, w, h, `rgb(${rough},${rough},${rough})`);
      if (bump !== undefined) fill(B.g, x, y, w, h, `rgb(${bump},${bump},${bump})`);
    },
    /** a window pane: sky-reflection gradient, lit warm at dusk by chance */
    glass(x, y, w, h, litChance = 0.35) {
      const grd = C.g.createLinearGradient(x, y, x + w * 0.3, y + h);
      grd.addColorStop(0, '#9fb6c6'); grd.addColorStop(0.45, '#4a6276'); grd.addColorStop(1, '#26323e');
      C.g.fillStyle = grd; C.g.fillRect(x, y, w, h);
      fill(R.g, x, y, w, h, '#141414'); fill(B.g, x, y, w, h, '#5a5a5a');
      if (r() < litChance) {
        const warm = r() < 0.7 ? '#ffd79a' : '#e8f0ff';
        const eg = E.g.createLinearGradient(x, y, x, y + h);
        eg.addColorStop(0, warm); eg.addColorStop(1, '#7a5a30');
        E.g.fillStyle = eg; E.g.fillRect(x, y, w, h);
      }
    },
    /** roller shutter (tris) pulled down `share` of the opening */
    shutter(x, y, w, h, share, color = '#cfc9bd') {
      const sh = h * share;
      fill(C.g, x, y, w, sh, color); fill(E.g, x, y, w, sh, '#000'); fill(R.g, x, y, w, sh, '#b4b4b4'); fill(B.g, x, y, w, sh, '#8a8a8a');
      C.g.fillStyle = 'rgba(0,0,0,0.16)';
      for (let k = 3; k < sh; k += 4) C.g.fillRect(x, y + k, w, 1);
    },
    /** dark shadow line (recess, slab edge) */
    shade(x, y, w, h, a = 0.25) { fill(C.g, x, y, w, h, `rgba(0,0,0,${a})`); fill(B.g, x, y, w, h, 'rgba(40,40,40,0.5)'); },
    grainBump(amp, s) { grain(B.g, S, S, amp, s); },
    C: C.g, E: E.g,
    done(bump = true) {
      return { map: toTex(C.c), emissiveMap: toTex(E.c), roughnessMap: toTex(R.c, false), bumpMap: bump ? toTex(B.c, false) : null };
    },
  };
}
const floorY = (f) => FACADE.size - (f + 1) * FL; // canvas top of floor f (0 = lowest)

const STYLES = {
  bauhaus(P) {
    P.wall('#f6f1e6', 8);
    for (let f = 0; f < 4; f++) {
      const y = floorY(f);
      const x0 = 14, w = BAY * 3 - 28, wy = y + 40, wh = 46;
      P.rect(x0 - 4, wy + wh, w + 8, 6, '#e4ddcf');                          // sill
      for (let x = x0; x < x0 + w; x += 34) P.glass(x, wy, 30, wh);          // ribbon window with mullions
      const sx = x0 + Math.floor(P.r() * 3) * 102;
      if (P.r() < 0.7) P.shutter(sx, wy, 98, wh, 0.3 + P.r() * 0.6, '#ddd6c8');
      P.shade(0, y, P.S, 7, 0.14);                                           // slab shadow
      P.glass(BAY * 3 + 52, y, 24, FL, 0.2);                                 // thermometer stair window
      P.rect(BAY * 3 + 52, y + FL - 4, 24, 4, '#ebe4d6');
    }
    return P.done(false);
  },
  block70s(P) {
    P.wall('#ede7db', 9);
    const C = P.C, gr = C.createLinearGradient(0, 0, 0, P.S); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(70,60,45,0.12)');
    C.fillStyle = gr; C.fillRect(0, 0, P.S, P.S);
    for (let f = 0; f < 4; f++) {
      const y = floorY(f);
      P.rect(0, y + FL - 10, P.S, 10, '#d3ccbf', 220, 150);                 // concrete floor band
      for (let b = 0; b < 4; b++) {
        const wide = (b + f) % 3 === 1, x = b * BAY + (wide ? 12 : 34), w = wide ? 104 : 60, wy = y + 30, wh = 62;
        P.rect(x - 3, wy - 12, w + 6, 12, '#d9d2c2', 200, 160);               // shutter box
        if (wide) { for (let k = 0; k < 3; k++) P.glass(x + k * (w / 3) + 2, wy, w / 3 - 4, wh); P.rect(x, wy + wh - 18, w, 18, '#e2dccf'); }
        else P.glass(x, wy, w, wh);
        P.shutter(x, wy, w, wh, P.r() < 0.8 ? 0.2 + P.r() * 0.75 : 0, '#c9c4b8');
        if (P.r() < 0.35) { P.rect(x + w - 34, wy + wh + 6, 32, 20, '#f2f2ee', 200, 200); C.fillStyle = '#7d7d7d'; C.beginPath(); C.arc(x + w - 18, wy + wh + 16, 7, 0, 7); C.fill(); }
        if (P.r() < 0.4) { C.fillStyle = 'rgba(80,70,55,0.1)'; C.fillRect(x + w / 2, wy + wh, 4, 40 + P.r() * 50); }
      }
    }
    return P.done(false);
  },
  modern(P) {
    P.wall('#f3f1ec', 6);
    for (let f = 0; f < 4; f++) {
      const y = floorY(f);
      for (let b = 0; b < 4; b++) {
        const x = b * BAY;
        P.rect(x, y, 18, FL, '#ddd2bd', 170, 170);                          // stone-clad pier
        P.glass(x + 24, y + 10, 98, 92, 0.4);
        P.rect(x + 22, y + 10, 4, 92, '#b8bcc0', 90); P.rect(x + 70, y + 10, 3, 92, '#b8bcc0', 90);
        C2(P, x + 22, y + 72, 102, 30);                                       // glass balcony rail
      }
      P.rect(0, y + FL - 12, P.S, 12, '#e9e6df', 200, 170);
    }
    return P.done(false);
  },
  haifaStone(P) {
    stones(P, '#e6dcc6', 16, 30, 60);
    for (let f = 0; f < 4; f++) {
      const y = floorY(f);
      for (let b = 0; b < 4; b++) {
        const x = b * BAY + 42, w = 44, wy = y + 30, wh = 72;
        archFrame(P, x, wy, w, wh);
        const open = P.r();
        if (open < 0.5) { P.rect(x - 22, wy, 20, wh, '#56734d', 200, 150); P.rect(x + w + 2, wy, 20, wh, '#56734d', 200, 150); }
        else if (open < 0.7) P.shutter(x, wy - w / 2 + 4, w, wh + w / 2 - 4, 1, '#5c7a52');
        P.rect(x - 6, wy + wh, w + 12, 7, '#f1e9d8', 200, 170);
      }
    }
    P.grainBump(20, 91);
    return P.done(true);
  },
  /** Jerusalem: warm chiseled limestone (palette shared with the wall, data/surfaces.js), tall arched windows, dark iron shutters. */
  jerusalemStone(P) {
    const J = SURFACES.jerusalemStone.palette ?? {};
    stones(P, J.base ?? '#e2cfa4', 21, 34, 70, 30);
    for (let f = 0; f < 4; f++) {
      const y = floorY(f);
      for (let b = 0; b < 4; b++) {
        const x = b * BAY + 40, w = 48, wy = y + 34, wh = 66;
        archFrame(P, x, wy, w, wh);
        if (P.r() < 0.55) P.shutter(x, wy, w, wh, 0.4 + P.r() * 0.6, '#3d4a3c');      // green-black steel shutters
        P.rect(x - 8, wy + wh, w + 16, 8, J.light ?? '#f1e3c2', 210, 200);              // thick stone sill
        P.shade(x - 8, wy + wh + 8, w + 16, 3, 0.2);
      }
      P.rect(0, y + FL - 6, P.S, 6, J.dark ?? '#c2a673', 230, 175);                    // dressed string course between floors
    }
    P.grainBump(28, 95);
    return P.done(true);
  },
  brick(P) {
    P.wall('#a24f36', 4);
    const C = P.C, r = P.r;
    for (let y = 0, row = 0; y < P.S; y += 8, row++) for (let x = (row % 2) * -10; x < P.S; x += 20) {
      const k = (r() - 0.5) * 30; C.fillStyle = `rgb(${(158 + k) | 0},${(76 + k * 0.6) | 0},${(52 + k * 0.4) | 0})`; C.fillRect(x + 1, y + 1, 18, 6);
    }
    for (let y = 0; y < P.S; y += 8) P.rect(0, y, P.S, 1, '#c8b6a2', 250, 90);
    for (let f = 0; f < 4; f++) {
      const y = floorY(f);
      for (let b = 0; b < 4; b++) {
        const x = b * BAY + 26, wy = y + 26, w = 76, wh = 80;
        P.rect(x - 6, wy - 10, w + 12, 10, '#cfcac0', 220, 170);
        P.glass(x, wy, w, wh, 0.3);
        for (let k = 1; k < 4; k++) P.rect(x + (k * w) / 4 - 1, wy, 3, wh, '#2c2c2c', 120);
        for (let k = 1; k < 4; k++) P.rect(x, wy + (k * wh) / 4 - 1, w, 3, '#2c2c2c', 120);
        P.rect(x - 4, wy + wh, w + 8, 6, '#cfcac0', 220, 170);
      }
    }
    P.grainBump(18, 92);
    return P.done(true);
  },
  ochre(P) {
    stones(P, '#e6cc9c', 22, 44, 90, 14);
    for (let f = 0; f < 4; f++) {
      const y = floorY(f);
      for (let b = 0; b < 4; b++) {
        const x = b * BAY + 40, wy = y + 34, w = 44, wh = 56;
        P.glass(x, wy, w, wh, 0.3);
        P.shade(x, wy, w, 10, 0.55); P.shade(x, wy, 8, wh, 0.45);            // deep reveal shadow (sun from the top-left)
        P.rect(x - 4, wy + wh, w + 8, 6, '#f0d9ac', 200, 200);
        if ((b + f) % 2 === 0) { P.rect(x + w + 18, y, 9, FL, '#ead0a0', 210, 220); P.shade(x + w + 27, y, 6, FL, 0.2); } // sun fin
      }
    }
    P.grainBump(26, 93);
    return P.done(true);
  },
  brutalist(P) {
    P.wall('#aaa59c', 10);
    const C = P.C, r = P.r;
    for (let y = 0; y < P.S; y += 10) { const k = (r() - 0.5) * 16; C.fillStyle = `rgba(${k > 0 ? 255 : 0},${k > 0 ? 255 : 0},${k > 0 ? 255 : 0},${Math.abs(k) / 120})`; C.fillRect(0, y, P.S, 10); P.rect(0, y, P.S, 1, 'rgba(60,60,60,0.25)', undefined, 100); }
    for (let y = 18; y < P.S; y += 42) for (let x = 20; x < P.S; x += 64) { C.fillStyle = 'rgba(40,40,40,0.5)'; C.beginPath(); C.arc(x, y, 2, 0, 7); C.fill(); }
    for (let f = 0; f < 4; f++) {
      const y = floorY(f);
      for (let x = 8; x < P.S - 8; x += 50) P.glass(x, y + 40, 46, 48, 0.35);
      P.shade(0, y + 40, P.S, 14, 0.6);                                       // deep overhang shadow
      for (let k = 0; k < 3; k++) { C.fillStyle = 'rgba(50,45,40,0.1)'; C.fillRect(r() * P.S, y + 88, 6, 30 + r() * 30); }
    }
    P.grainBump(30, 94);
    return P.done(true);
  },
};

/** Glass balcony rail: translucent teal over whatever is behind. */
function C2(P, x, y, w, h) { P.C.fillStyle = 'rgba(150,200,205,0.45)'; P.C.fillRect(x, y, w, h); P.C.fillStyle = 'rgba(255,255,255,0.6)'; P.C.fillRect(x, y, w, 2); }

/** Ashlar coursing: blocks of varying length and tone with mortar joints. */
function stones(P, base, rowH, minW, maxW, jitter = 18) {
  P.wall(base, 8);
  const C = P.C, r = P.r, col = new THREE.Color(base);
  for (let y = 0; y < P.S; y += rowH) {
    for (let x = -r() * maxW; x < P.S; ) {
      const w = minW + r() * (maxW - minW), k = (r() - 0.5) * jitter;
      C.fillStyle = `rgb(${(col.r * 255 + k) | 0},${(col.g * 255 + k) | 0},${(col.b * 255 + k * 0.8) | 0})`;
      C.fillRect(x + 1, y + 1, w - 2, rowH - 2);
      P.rect(x, y, 1.5, rowH, 'rgba(120,105,80,0.5)', undefined, 70);
      x += w;
    }
    P.rect(0, y, P.S, 1.5, 'rgba(120,105,80,0.5)', undefined, 70);
  }
}

/** Arched window with a stone surround and keystone. */
function archFrame(P, x, y, w, h) {
  const C = P.C, rr = w / 2;
  C.fillStyle = '#f3ecdc'; C.beginPath(); C.arc(x + rr, y, rr + 6, Math.PI, 0); C.fill(); C.fillRect(x - 6, y, w + 12, h);
  P.glass(x, y, w, h);
  const grd = C.createLinearGradient(x, y - rr, x, y);
  grd.addColorStop(0, '#9fb6c6'); grd.addColorStop(1, '#4a6276');
  C.fillStyle = grd; C.beginPath(); C.arc(x + rr, y, rr, Math.PI, 0); C.fill();
  P.E.fillStyle = '#000'; P.E.fillRect(x, y - rr, w, rr);
  P.rect(x + rr - 5, y - rr - 7, 10, 12, '#fbf6ea', 200, 210);
}

/** @type {Record<string, any>} */
const cache = {};

/** The facade material for a style (vertex colors tint the walls; emissive windows follow the dusk). @param {string} style */
export function facadeMaterial(style) {
  if (cache[style]) return cache[style];
  const set = STYLES[style](painter(style.length * 977 + style.charCodeAt(0)));
  const mat = new THREE.MeshStandardMaterial({
    map: set.map, roughnessMap: set.roughnessMap, bumpMap: set.bumpMap ?? null, bumpScale: 1.2,
    emissive: new THREE.Color('#ffffff'), emissiveMap: set.emissiveMap, emissiveIntensity: 0,
    vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: GRAPHICS.env.facade,
  });
  mat.name = `facade-${style}`;
  registerDusk(mat, 0, GRAPHICS.dusk.windows);
  cache[style] = mat;
  return mat;
}

export const FACADE_STYLES = Object.keys(STYLES);

/** Curtain-wall glass for the towers: floor bands, mullions, tinted panes, lit offices at dusk. Covers 8 m × 8 m. */
export function glassTowerMaterial(glass, frame) {
  const S = 256, C = makeCanvas(S, S), E = makeCanvas(S, S), R = makeCanvas(S, S), r = mulberry32(glass.length * 31);
  E.g.fillStyle = '#000'; E.g.fillRect(0, 0, S, S);
  R.g.fillStyle = '#1a1a1a'; R.g.fillRect(0, 0, S, S);
  const base = new THREE.Color(glass);
  for (let y = 0; y < S; y += 64) for (let x = 0; x < S; x += 64) {
    const k = (r() - 0.5) * 0.12, c = base.clone().offsetHSL(0, 0, k);
    const grd = C.g.createLinearGradient(x, y, x + 64, y + 64);
    grd.addColorStop(0, '#' + c.clone().offsetHSL(0, 0, 0.12).getHexString()); grd.addColorStop(1, '#' + c.getHexString());
    C.g.fillStyle = grd; C.g.fillRect(x, y, 64, 64);
    if (r() < 0.4) { E.g.fillStyle = r() < 0.6 ? '#fff1cf' : '#dfe9ff'; E.g.fillRect(x + 3, y + 10, 58, 50); }
  }
  C.g.fillStyle = frame;
  for (let y = 0; y < S; y += 64) { C.g.fillRect(0, y, S, 8); R.g.fillStyle = '#909090'; R.g.fillRect(0, y, S, 8); }
  for (let x = 0; x < S; x += 64) { C.g.fillRect(x, 0, 3, S); R.g.fillStyle = '#909090'; R.g.fillRect(x, 0, 3, S); }
  C.g.fillStyle = frame;
  for (let y = 0; y < S; y += 64) for (let x = 0; x < S; x += 64) C.g.fillRect(x + 32, y, 2, 64);
  const mat = new THREE.MeshStandardMaterial({
    map: toTex(C.c), roughnessMap: toTex(R.c, false), emissive: new THREE.Color('#ffffff'), emissiveMap: toTex(E.c), emissiveIntensity: 0,
    roughness: 1, metalness: 0.75, envMapIntensity: GRAPHICS.env.glass,
  });
  mat.name = 'glassTower';
  registerDusk(mat, 0, GRAPHICS.dusk.windows * 0.8);
  return mat;
}
