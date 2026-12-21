// @ts-check
/**
 * The desert east of the city (pure data), reached by Highway 1: sand, salt flats, sinkholes,
 * boulders and acacias, a rest-stop kiosk with the RZR, and the (sunken) Dead Sea at the end of the road.
 */

const CONFIG = {
  seaX: 560, seabedY: -2.5, seaLevel: -0.15,
  sinkholes: 11, rocks: 34, acacias: 26, dunes: 16,
  salt: [[498, 558, -118, -14], [505, 558, 14, 96], [515, 558, 136, 240]],
  restStop: { minX: 334, maxX: 358, minZ: 10, maxZ: 28 },
};

/** @param {any} ctx @param {any} hw Highway 1 road record */
export function buildDesert(ctx, hw) {
  const { out, L, R, rng, solid } = ctx;
  const B = L.bounds, x0 = L.city.maxX, sea = CONFIG.seaX, hh = hw.width / 2;
  const sand = (minX, maxX, minZ, maxZ) => out.pads.push({ minX, maxX, minZ, maxZ, y: 0, surface: 'sand' });
  sand(x0, sea, B.minZ, hw.c - hh);
  sand(x0, sea, hw.c + hh, B.maxZ);
  sand(hw.max, sea, hw.c - hh, hw.c + hh);
  for (const [a, b, c, d] of CONFIG.salt) out.pads.push({ minX: a, maxX: b, minZ: c, maxZ: d, y: 0, surface: 'salt' });
  out.areas.push({ key: 'saltFlats', minX: 498, maxX: sea, minZ: B.minZ, maxZ: B.maxZ });

  // The Dead Sea: a sunken seabed under a (very salty) water body.
  const seaRect = { minX: sea, maxX: B.maxX, minZ: B.minZ, maxZ: B.maxZ };
  out.pads.push({ ...seaRect, y: CONFIG.seabedY, surface: 'seabed', override: true });
  out.water.push({ key: 'deadSea', ...seaRect, level: CONFIG.seaLevel, salty: true, look: 'deadSea', bedY: CONFIG.seabedY, view: { ...seaRect, maxX: 1400 } });
  out.areas.push({ key: 'deadSea', ...seaRect });

  // Rest stop: the last kiosk before the desert.
  const rs = CONFIG.restStop;
  out.pads.push({ ...rs, y: L.curbH, surface: 'plaza' });
  out.curbs.push({ x1: rs.minX, z1: rs.minZ, x2: rs.maxX, z2: rs.minZ, red: 0 });
  const kx = rs.minX + 4, kz = rs.maxZ - 4;
  out.kiosks.push({ x: kx, z: kz, angle: -Math.PI / 2, y: L.curbH, sign: 'lastKiosk' });
  solid(kx - 1.7, kx + 1.7, kz - 1.7, kz + 1.7, 3.2, 'kiosk');
  for (const x of [rs.minX + 11, rs.minX + 17]) { out.props.umbrellas.push({ x, z: rs.maxZ - 5 }); out.props.tables.push({ x, z: rs.maxZ - 5 }); out.props.chairs.push({ x: x - 0.8, z: rs.maxZ - 5, angle: 0 }, { x: x + 0.8, z: rs.maxZ - 5, angle: Math.PI }); }
  for (const x of [rs.minX + 1.5, rs.maxX - 1.5]) { out.props.palms.push({ x, z: rs.maxZ - 1.5, s: 1.1 }); solid(x - 0.3, x + 0.3, rs.maxZ - 1.8, rs.maxZ - 1.2, 7, 'palm'); }
  out.areas.push({ key: 'restStop', ...rs });

  // Highway signs (green, with the distance to the sea, which keeps changing).
  out.highwaySigns.push({ x: 300, z: hw.c + hh + 4, angle: 0, text: 'deadSeaSign' }, { x: 470, z: hw.c + hh + 4, angle: 0, text: 'sinkholeSign' });
  for (const s of out.highwaySigns) for (const o of [-2.6, 2.6]) solid(s.x - 0.15, s.x + 0.15, s.z + o - 0.15, s.z + o + 0.15, 5, 'sign');

  // Keep-out spots: the highway, the rest stop, the shore strip.
  const clear = (x, z, r) =>
    Math.abs(z - hw.c) > hh + r + 3 && !(x > rs.minX - r - 4 && x < rs.maxX + r + 4 && z > rs.minZ - r - 4 && z < rs.maxZ + r + 4) &&
    x > x0 + r + 6 && x < sea - r - 2 && z > B.minZ + r + 2 && z < B.maxZ - r - 2;
  const placed = [];
  const spot = (r, minX = x0, maxX = sea) => {
    for (let k = 0; k < 60; k++) {
      const x = R(minX, maxX), z = R(B.minZ, B.maxZ);
      if (!clear(x, z, r) || placed.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r + 4)) continue;
      placed.push({ x, z, r });
      return { x, z };
    }
    return null;
  };
  // Sinkholes: the shore is collapsing. They cluster toward the sea.
  for (let k = 0; k < CONFIG.sinkholes; k++) {
    const r = R(2.6, 4.6), p = spot(r, k < 6 ? 470 : 380, sea);
    if (!p) continue;
    out.sinkholes.push({ ...p, r });
    out.props.warnSigns.push({ x: p.x + r + 1.5, z: p.z, angle: rng() * Math.PI * 2 });
  }
  for (let k = 0; k < CONFIG.rocks; k++) {
    const s = R(0.8, 2.6), p = spot(s);
    if (!p) continue;
    out.props.rocks.push({ ...p, s, angle: rng() * 6 });
    solid(p.x - s * 0.75, p.x + s * 0.75, p.z - s * 0.75, p.z + s * 0.75, s * 1.2, 'rock');
  }
  for (let k = 0; k < CONFIG.acacias; k++) {
    const s = R(0.9, 1.4), p = spot(2.5);
    if (!p) continue;
    out.props.acacias.push({ ...p, s, angle: rng() * 6 });
    solid(p.x - 0.25, p.x + 0.25, p.z - 0.25, p.z + 0.25, 4, 'tree');
  }
  // Dunes beyond the edge of the playable area (scenery only).
  for (let k = 0; k < CONFIG.dunes; k++) {
    const north = k % 2 === 0;
    out.dunes.push({ x: R(x0 + 20, sea - 10), z: north ? R(B.minZ - 130, B.minZ - 30) : R(B.maxZ + 30, B.maxZ + 130), rx: R(25, 60), rz: R(18, 40), h: R(6, 18) });
  }
}
