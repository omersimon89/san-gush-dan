// @ts-check
import { makeCanvas, toTex, grain, blotches, wrap } from './textures.js';
import { mulberry32 } from '../core/Random.js';

/**
 * Procedural PBR texture sets for the surfaces in data/surfaces.js that textures.js doesn't already draw:
 * Jerusalem stone, grass, soil, sand and Negev gravel. Each returns { map, roughnessMap, bumpMap } drawn from the same
 * features (so a stone's mortar groove is dark, rough and low at once). Colors come from the surface's `palette`, so a
 * palette sampled from a reference photo (references/) changes the look without touching this code. All tile seamlessly.
 */

/** Color, roughness (white = rough) and bump (white = high) canvases drawn together. */
function layers(S) {
  const col = makeCanvas(S, S), rough = makeCanvas(S, S), bump = makeCanvas(S, S);
  const fill = (L, c) => { L.g.fillStyle = c; L.g.fillRect(0, 0, S, S); };
  return { S, col: col.g, rough: rough.g, bump: bump.g, fill: (c, r, b) => { fill(col, c); fill(rough, r); fill(bump, b); },
    done: () => ({ map: toTex(col.c), roughnessMap: toTex(rough.c, false), bumpMap: toTex(bump.c, false) }) };
}
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const rgb = ([r, g, b], k = 0) => `rgb(${(r + k) | 0},${(g + k) | 0},${(b + k * 0.85) | 0})`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Small speckles: `n` dots of up to `size` px in a color, with matching bump. */
function speckle(L, r, n, size, color, bumpColor) {
  for (let i = 0; i < n; i++) {
    const x = r() * L.S, y = r() * L.S, s = 0.6 + r() * size;
    L.col.fillStyle = color(r()); L.col.fillRect(x, y, s, s);
    if (bumpColor) { L.bump.fillStyle = bumpColor; L.bump.fillRect(x, y, s, s); }
  }
}

/** Jerusalem stone: courses of warm limestone blocks, each its own tone, chiseled (tooled) faces, deep mortar. Covers `tile` m. */
function jerusalemStone(P) {
  const L = layers(512), r = mulberry32(301), S = L.S, base = hex(P.base), light = hex(P.light), dark = hex(P.dark);
  L.fill(P.mortar, '#f2f2f2', '#3c3c3c');
  const rowH = 64;
  for (let y = 0; y < S; y += rowH) {
    for (let x = -r() * 90; x < S;) {
      const w = 70 + r() * 90, t = r(), c = t < 0.15 ? mix(base, dark, 0.5 + r() * 0.4) : t > 0.8 ? mix(base, light, 0.4 + r() * 0.5) : mix(base, light, r() * 0.25);
      const x0 = x + 3, y0 = y + 3, bw = w - 6, bh = rowH - 6;
      wrap(S, S, x0, y0, (px, py) => {
        L.col.fillStyle = rgb(c); L.col.fillRect(px, py, bw, bh);
        const b = 185 + ((t * 40) | 0); // each block stands a little proud of its neighbors
        L.bump.fillStyle = `rgb(${b},${b},${b})`; L.bump.fillRect(px, py, bw, bh);
        L.rough.fillStyle = '#dcdcdc'; L.rough.fillRect(px, py, bw, bh);
        // Tooled face: fine diagonal chisel strokes (the classic "tobza" finish), lighter edges where the block is dressed.
        L.bump.strokeStyle = 'rgba(90,90,90,0.35)'; L.bump.lineWidth = 1;
        for (let k = 0; k < bw + bh; k += 4 + r() * 3) { L.bump.beginPath(); L.bump.moveTo(px + Math.min(k, bw), py + Math.max(0, k - bw)); L.bump.lineTo(px + Math.max(0, k - bh), py + Math.min(k, bh)); L.bump.stroke(); }
        L.col.fillStyle = 'rgba(255,248,230,0.16)'; L.col.fillRect(px, py, bw, 3); L.col.fillRect(px, py, 3, bh);
        L.col.fillStyle = 'rgba(70,50,20,0.14)'; L.col.fillRect(px, py + bh - 3, bw, 3);
      });
      x += w;
    }
  }
  blotches(L.col, S, S, 18, 'rgba(120,96,60,A)', 30, 90, 0.12, 302);  // weathering
  blotches(L.col, S, S, 10, 'rgba(255,240,210,A)', 20, 60, 0.1, 303); // sun-bleached patches
  speckle(L, r, 1400, 1.4, (k) => `rgba(${k < 0.5 ? '120,100,70' : '250,240,220'},0.35)`, null); // fossil pits / calcite
  grain(L.col, S, S, 9, 304); grain(L.bump, S, S, 26, 305); grain(L.rough, S, S, 14, 306);
  return L.done();
}

/** Grass: base green with clover, blades and dry / bare patches (soil shows through). */
function grass(P) {
  const L = layers(512), r = mulberry32(311), S = L.S, base = hex(P.base);
  L.fill(P.base, '#f0f0f0', '#808080');
  blotches(L.col, S, S, 26, `rgba(${hex(P.dry).join(',')},A)`, 25, 80, 0.55, 312);   // dry, yellowed patches
  blotches(L.col, S, S, 12, `rgba(${hex(P.soil).join(',')},A)`, 10, 34, 0.5, 313);  // bare soil
  blotches(L.col, S, S, 20, `rgba(${hex(P.lush).join(',')},A)`, 20, 70, 0.4, 314);  // lush, darker clumps
  for (let i = 0; i < 9000; i++) { // blades: short strokes, light tips
    const x = r() * S, y = r() * S, k = (r() - 0.5) * 50, h = 2 + r() * 4;
    L.col.fillStyle = rgb(base, k); L.col.fillRect(x, y, 1, h);
    const b = 150 + ((r() * 80) | 0);
    L.bump.fillStyle = `rgb(${b},${b},${b})`; L.bump.fillRect(x, y, 1, h);
  }
  speckle(L, r, 260, 2.2, () => 'rgba(245,240,200,0.7)', '#b0b0b0'); // little flowers
  grain(L.col, S, S, 8, 315); grain(L.rough, S, S, 10, 316);
  return L.done();
}

/** Soil: terra rossa with clods, small stones and root lines. */
function soil(P) {
  const L = layers(512), r = mulberry32(321), S = L.S;
  L.fill(P.base, '#f4f4f4', '#7a7a7a');
  blotches(L.col, S, S, 30, `rgba(${hex(P.dark).join(',')},A)`, 15, 60, 0.5, 322);
  blotches(L.col, S, S, 20, `rgba(${hex(P.light).join(',')},A)`, 15, 50, 0.4, 323);
  for (let i = 0; i < 380; i++) { // clods and stones, raised
    const x = r() * S, y = r() * S, s = 2 + r() * 6, stone = r() < 0.35;
    wrap(S, S, x, y, (px, py) => {
      L.col.fillStyle = stone ? `rgba(200,190,170,${0.6 + r() * 0.3})` : `rgba(80,45,25,${0.3 + r() * 0.3})`;
      L.col.beginPath(); L.col.arc(px, py, s, 0, 7); L.col.fill();
      L.bump.fillStyle = stone ? '#d6d6d6' : '#a0a0a0'; L.bump.beginPath(); L.bump.arc(px, py, s, 0, 7); L.bump.fill();
    });
  }
  grain(L.col, S, S, 12, 324); grain(L.bump, S, S, 30, 325);
  return L.done();
}

/** Sand: wind ripples (bump and a faint tone), scattered pebbles and shell bits. */
function sand(P) {
  const L = layers(512), r = mulberry32(331), S = L.S;
  L.fill(P.base, '#f6f6f6', '#808080');
  blotches(L.col, S, S, 20, `rgba(${hex(P.dark).join(',')},A)`, 30, 90, 0.18, 332);
  blotches(L.col, S, S, 16, `rgba(${hex(P.light).join(',')},A)`, 30, 90, 0.2, 333);
  for (let y = 0; y < S; y++) { // ripples: a wavy sine across, crest light, trough shaded (period divides S → tiles)
    for (let x = 0; x < S; x += 4) {
      const v = Math.sin(((y + 6 * Math.sin((x / S) * Math.PI * 4)) / S) * Math.PI * 2 * 22);
      L.bump.fillStyle = `rgb(${(128 + v * 60) | 0},${(128 + v * 60) | 0},${(128 + v * 60) | 0})`; L.bump.fillRect(x, y, 4, 1);
      if (v > 0.7) { L.col.fillStyle = 'rgba(255,250,235,0.06)'; L.col.fillRect(x, y, 4, 1); }
      else if (v < -0.7) { L.col.fillStyle = 'rgba(120,90,50,0.05)'; L.col.fillRect(x, y, 4, 1); }
    }
  }
  speckle(L, r, 500, 1.8, (k) => (k < 0.6 ? 'rgba(150,120,90,0.6)' : 'rgba(250,245,235,0.8)'), '#c0c0c0');
  grain(L.col, S, S, 10, 334); grain(L.rough, S, S, 8, 335);
  return L.done();
}

/** Negev gravel (hamada): a pale grit floor packed with dark, sun-varnished pebbles; rough everywhere. */
function gravel(P) {
  const L = layers(512), r = mulberry32(341), S = L.S, dark = hex(P.pebble), light = hex(P.light);
  L.fill(P.base, '#fafafa', '#707070');
  blotches(L.col, S, S, 24, `rgba(${hex(P.dust).join(',')},A)`, 25, 80, 0.35, 342);
  for (let i = 0; i < 4200; i++) {
    const x = r() * S, y = r() * S, s = 1 + r() * r() * 4.5, c = r() < 0.6 ? mix(dark, light, r() * 0.5) : mix(light, hex(P.base), r() * 0.5);
    wrap(S, S, x, y, (px, py) => {
      L.col.fillStyle = rgb(c); L.col.beginPath(); L.col.ellipse(px, py, s, s * (0.6 + r() * 0.4), r() * 3, 0, 7); L.col.fill();
      L.col.fillStyle = 'rgba(255,240,220,0.1)'; L.col.fillRect(px - s * 0.4, py - s * 0.5, s * 0.5, 1); // varnish glint
      const b = 150 + ((s * 14) | 0);
      L.bump.fillStyle = `rgb(${b},${b},${b})`;
      L.bump.beginPath(); L.bump.arc(px, py, s, 0, 7); L.bump.fill();
      L.rough.fillStyle = '#c8c8c8'; L.rough.beginPath(); L.rough.arc(px, py, s * 0.7, 0, 7); L.rough.fill();
    });
  }
  grain(L.col, S, S, 10, 343); grain(L.bump, S, S, 12, 344);
  return L.done();
}

/** Generators by name (data/surfaces.js `generator`). @type {Record<string, (palette:any) => any>} */
export const SURFACE_GENERATORS = { jerusalemStone, grass, soil, sand, gravel };
