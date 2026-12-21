// @ts-check
import { lam, box, mesh, block } from './newRegionModels.js';

/**
 * Meshes for the sunken Ayalon: concrete retaining walls, bridge parapets and piers.
 * The trench floor and the bridge decks are pads. (Petah Tikva's models: censoredModels.js.)
 */

/** @param {any} L layout @param {any} M materials @param {any} chunks */
export function buildAyalonModels(L, M, chunks) {
  const A = L.ayalon;
  if (A) buildTrench(A, L, M, chunks);
}

function buildTrench(A, L, M, chunks) {
  const wallMat = lam({ color: '#b5afa4' }), capMat = lam({ color: '#d8d3c8' }), railMat = M.metal;
  const floor = -A.depth - 0.05;
  for (const w of A.walls) {
    const g = chunks.get((w.minX + w.maxX) / 2, (w.minZ + w.maxZ) / 2), top = w.under ? -0.05 : 1.1;
    block(g, w, top - floor, wallMat, floor);
    if (!w.under) block(g, { ...w, minX: w.minX - 0.05, maxX: w.maxX + 0.05 }, 0.12, capMat, top);
    // Vertical form-work grooves on the trench face, every 4 m.
    const inner = w.minX < A.x0 + 1 ? w.maxX + 0.02 : w.minX - 0.02;
    for (let z = w.minZ + 2; z < w.maxZ - 1; z += 4) mesh(g, box(0.04, A.depth - 0.4, 0.25), M.darkConcrete, inner, floor + (A.depth - 0.4) / 2 + 0.2, z).castShadow = false;
  }
  for (const b of A.bridges) {
    const cz = (b.z0 + b.z1) / 2, g = chunks.get((A.x0 + A.x1) / 2, cz), cx = (A.x0 + A.x1) / 2;
    // Parapets on both sides with a steel handrail, and the piers in the median.
    for (const z of [b.z0 + 0.2, b.z1 - 0.2]) {
      mesh(g, box(A.x1 - A.x0, 0.8, 0.4), capMat, cx, 0.4, z);
      mesh(g, box(A.x1 - A.x0, 0.08, 0.12), railMat, cx, 1.1, z);
    }
    mesh(g, box(0.9, A.depth - 0.8, (b.z1 - b.z0) - 3), wallMat, cx, floor + (A.depth - 0.8) / 2, cz);
    // A dark band under the deck so the underside reads as a bridge.
    mesh(g, box(A.x1 - A.x0, 0.1, b.z1 - b.z0), M.darkConcrete, cx, -0.85, cz).castShadow = false;
  }
}

