// @ts-check
/**
 * More to do on the Hermon and in Eilat (pure data).
 * Hermon: an icy sled run beside the lift (you slide), snowmen, sleds, ski racks, snow piles, avalanche signs and a
 * hot-cocoa kiosk (a food store). Eilat: loungers under umbrellas, a wooden pier into the Red Sea with two jet-skis to
 * ride, moored boats and a banana boat, and souvenir / smoothie stalls on the boardwalk (No-VAT food stores).
 */

export const RESORT = {
  sledRun: { minX: 380, maxX: 462, minZ: -1224, maxZ: -1213 },
  snowmen: [[304, -1206], [306, -1193], [308, -1183], [372, -1229], [392, -1230], [452, -1208]],
  sleds: [[376, -1220], [377, -1217], [458, -1219]],
  skiRacks: [[366, -1216, Math.PI / 2], [366, -1209, Math.PI / 2]],
  snowPiles: [[312, -1216, 2.4], [318, -1176, 2], [350, -1176, 2.2]],
  avalancheSigns: [[378, -1210, 0], [338.5, -1150, -Math.PI / 2]],
  cocoa: { x: 322, z: -1224, angle: Math.PI / 2 },
  pier: { minX: 600, maxX: 606, minZ: 1183, maxZ: 1228, y: 0.6 },
  jetskis: [[589, 1199, Math.PI / 2], [595, 1199, Math.PI / 2]], // side by side by the pier, noses out to sea
  boats: [[622, 1206, 0, 'motor'], [626, 1222, 0.3, 'sail'], [578, 1226, -0.2, 'motor']],
  bananaBoat: { x: 650, z: 1212, angle: 0.2 },
  loungerRows: { x0: 404, x1: 680, step: 23, z: 1174 },
  stalls: [{ x: 433, kind: 'smoothie' }, { x: 501, kind: 'souvenir' }, { x: 569, kind: 'smoothie' }, { x: 637, kind: 'souvenir' }],
  stallZ: 1161,
};

/** @param {any} ctx @param {(x:number, z:number) => number} T */
export function buildResortExtras(ctx, T) {
  const { out, L, solid } = ctx, R = RESORT, res = out.resort;
  const free = (r) => !out.colliders.some((b) => b.minX < r.maxX && b.maxX > r.minX && b.minZ < r.maxZ && b.maxZ > r.minZ);

  // --- Hermon ---
  const S = R.sledRun;
  out.pads.push({ ...S, y: 0, surface: 'ice' });
  out.areas.push({ key: 'sledRun', ...S });
  for (const [x, z] of R.snowmen) { res.snowmen.push({ x, z, y: T(x, z), s: 0.9 + ((x * 7) % 3) * 0.12 }); solid(x - 0.5, x + 0.5, z - 0.5, z + 0.5, 1.9, 'snowman'); }
  for (const [x, z] of R.sleds) res.sleds.push({ x, z, y: T(x, z), angle: 0 });
  for (const [x, z, angle] of R.skiRacks) { res.skiRacks.push({ x, z, y: T(x, z), angle }); solid(x - 0.3, x + 0.3, z - 1.2, z + 1.2, 1.6, 'skiRack'); }
  for (const [x, z, r] of R.snowPiles) { res.snowPiles = res.snowPiles ?? []; res.snowPiles.push({ x, z, r, y: T(x, z) }); solid(x - r * 0.6, x + r * 0.6, z - r * 0.6, z + r * 0.6, r * 0.55, 'snowPile'); }
  res.signs = R.avalancheSigns.map(([x, z, angle]) => { solid(x - 0.1, x + 0.1, z - 0.1, z + 0.1, 2.6, 'sign'); return { x, z, y: T(x, z), angle, text: 'avalanche' }; });
  const c = R.cocoa;
  out.kiosks.push({ x: c.x, z: c.z, angle: c.angle, y: T(c.x, c.z), sign: 'cocoaSign' });
  solid(c.x - 1.7, c.x + 1.7, c.z - 1.7, c.z + 1.7, 3.2, 'kiosk');

  // --- Eilat ---
  const P = R.pier;
  out.pads.push({ minX: P.minX, maxX: P.maxX, minZ: P.minZ, maxZ: P.maxZ, y: P.y, base: -1.5, surface: 'pier', override: true });
  for (const x of [P.minX, P.maxX - 0.15]) solid(x, x + 0.15, P.minZ + 2, P.maxZ, P.y + 1, 'pierRail');
  solid(P.minX, P.maxX, P.maxZ - 0.15, P.maxZ, P.y + 1, 'pierRail');
  res.pier = P;
  out.areas.push({ key: 'eilatPier', ...P });
  out.extraVehicles = (out.extraVehicles ?? []).concat(R.jetskis.map(([x, z, angle]) => ({ type: 'jetski', x, z, angle })));
  for (const [x, z, angle, type] of R.boats) {
    res.boats.push({ x, z, angle, type });
    solid(x - 3.2, x + 3.2, z - 1.4, z + 1.4, 1.6, 'boat');
  }
  res.bananaBoat = R.bananaBoat;
  const LR = R.loungerRows;
  for (let x = LR.x0; x < LR.x1; x += LR.step) {
    const umb = { minX: x - 2.6, maxX: x + 2.6, minZ: LR.z - 1.2, maxZ: LR.z + 2.4 };
    if (!free(umb) || (x > P.minX - 6 && x < P.maxX + 6)) continue;
    out.props.umbrellas.push({ x, z: LR.z });
    solid(x - 0.08, x + 0.08, LR.z - 0.08, LR.z + 0.08, 2.4, 'umbrella');
    for (const dx of [-1.3, 1.3]) { res.loungers.push({ x: x + dx, z: LR.z + 1.2, angle: Math.PI / 2 }); solid(x + dx - 0.35, x + dx + 0.35, LR.z + 0.2, LR.z + 2.2, 0.45, 'lounger'); }
  }
  for (const s of R.stalls) {
    const st = { x: s.x, z: R.stallZ, kind: s.kind, angle: -Math.PI / 2, y: L.curbH };
    if (!free({ minX: s.x - 1.6, maxX: s.x + 1.6, minZ: R.stallZ - 1.2, maxZ: R.stallZ + 1.2 })) continue;
    res.stalls.push(st);
    solid(s.x - 1.5, s.x + 1.5, R.stallZ - 0.6, R.stallZ + 1, 1.1, 'stall');
  }
}
