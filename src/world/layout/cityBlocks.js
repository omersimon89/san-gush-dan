// @ts-check
/**
 * City block builders (pure data): building lots, Meir Park, Dizengoff Square, the TAMA 38 site, the café.
 * Each takes the generator context and the block's inner rectangle (inside its sidewalks).
 */

/**
 * @typedef {{ out:any, rng:() => number, R:(a:number, b:number) => number, RI:(a:number, b:number) => number,
 *   solid:(minX:number, maxX:number, minZ:number, maxZ:number, height:number, tag?:string) => void, L:any }} Ctx
 * @typedef {{minX:number, maxX:number, minZ:number, maxZ:number}} Rect
 */

/**
 * Buildings around the block edge, a tree in each inner lot.
 * @param {Ctx} ctx @param {Rect} inner
 * @param {{towerChance?:number, floors?:[number, number], balconies?:number, construction?:boolean, cafe?:boolean, only?:(ix:number, iz:number, nx:number, nz:number) => boolean}} opts
 */
export function buildLots(ctx, inner, opts) {
  const { out, R, RI, rng, L, solid } = ctx;
  const w = inner.maxX - inner.minX, d = inner.maxZ - inner.minZ;
  const nx = Math.max(1, Math.round(w / L.lotSize)), nz = Math.max(1, Math.round(d / L.lotSize));
  const cw = w / nx, cd = d / nz;
  const [fMin, fMax] = opts.floors ?? [3, 5];
  for (let ix = 0; ix < nx; ix++) {
    for (let iz = 0; iz < nz; iz++) {
      if (opts.only && !opts.only(ix, iz, nx, nz)) continue;
      const cell = { minX: inner.minX + ix * cw, maxX: inner.minX + (ix + 1) * cw, minZ: inner.minZ + iz * cd, maxZ: inner.minZ + (iz + 1) * cd };
      const edge = ix === 0 || iz === 0 || ix === nx - 1 || iz === nz - 1;
      if (opts.construction && ix === nx - 1 && iz === 1) { buildConstruction(ctx, cell); continue; }
      if (!edge) {
        const x = (cell.minX + cell.maxX) / 2, z = (cell.minZ + cell.maxZ) / 2;
        out.props.trees.push({ x, z, s: R(1.2, 1.6) });
        solid(x - 0.35, x + 0.35, z - 0.35, z + 0.35, 4, 'tree');
        continue;
      }
      const gap = R(1.0, 2.2);
      const b = { minX: cell.minX + gap, maxX: cell.maxX - gap, minZ: cell.minZ + gap, maxZ: cell.maxZ - gap };
      const floors = rng() < (opts.towerChance ?? 0) ? RI(8, 14) : RI(fMin, fMax);
      const h = floors * L.floorH + 0.5;
      const cafe = !!opts.cafe && ix === 0 && iz === nz - 1;
      const facing = cafe ? '-x' : iz === 0 ? '-z' : iz === nz - 1 ? '+z' : ix === 0 ? '-x' : '+x';
      out.buildings.push({ ...b, h, floors, color: RI(0, L.buildingColors - 1), facing, balconies: rng() < (opts.balconies ?? 0.75), roof: roofItems(ctx, b, h), cafe });
      solid(b.minX, b.maxX, b.minZ, b.maxZ, h, 'building');
    }
  }
}

/** Solar water heaters and AC units: every Israeli roof. @param {Ctx} ctx @param {Rect} b @param {number} h */
export function roofItems(ctx, b, h) {
  const { R, RI } = ctx;
  const items = [];
  const place = (type) => items.push({ type, x: R(b.minX + 1.6, b.maxX - 1.6), z: R(b.minZ + 1.6, b.maxZ - 1.6), y: h });
  for (let k = RI(1, 4); k > 0; k--) place('solar');
  for (let k = RI(0, 3); k > 0; k--) place('ac');
  return items;
}

/** The fenced, abandoned TAMA 38 site. @param {Ctx} ctx @param {Rect} cell */
function buildConstruction(ctx, cell) {
  const { out, solid } = ctx;
  const c = { minX: cell.minX + 0.5, maxX: cell.maxX - 0.5, minZ: cell.minZ + 0.5, maxZ: cell.maxZ - 0.5 };
  const midZ = (c.minZ + c.maxZ) / 2, gap = 4.5;
  const fences = [
    { x1: c.minX, z1: c.minZ, x2: c.maxX, z2: c.minZ },
    { x1: c.minX, z1: c.maxZ, x2: c.maxX, z2: c.maxZ },
    { x1: c.minX, z1: c.minZ, x2: c.minX, z2: c.maxZ },
    { x1: c.maxX, z1: c.minZ, x2: c.maxX, z2: midZ - gap / 2 },
    { x1: c.maxX, z1: midZ + gap / 2, x2: c.maxX, z2: c.maxZ },
  ];
  for (const f of fences) solid(Math.min(f.x1, f.x2) - 0.1, Math.max(f.x1, f.x2) + 0.1, Math.min(f.z1, f.z2) - 0.1, Math.max(f.z1, f.z2) + 0.1, 2.4, 'fence');

  const sk = { minX: c.minX + 3.5, maxX: c.minX + 3.5 + (c.maxX - c.minX) * 0.45, minZ: c.minZ + 2, maxZ: c.maxZ - 2 };
  const columns = [];
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
    const x = sk.minX + ((sk.maxX - sk.minX) * a) / 2, z = sk.minZ + ((sk.maxZ - sk.minZ) * b) / 2;
    columns.push({ x, z });
    solid(x - 0.25, x + 0.25, z - 0.25, z + 0.25, 7, 'column');
  }
  const crane = { x: c.minX + 1.3, z: c.minZ + 1.3, h: 26 };
  solid(crane.x - 0.8, crane.x + 0.8, crane.z - 0.8, crane.z + 0.8, crane.h, 'crane');
  const pit = { minX: sk.maxX + 1.5, maxX: c.maxX - 1.5, minZ: c.minZ + 2, maxZ: c.maxZ - 2 };
  for (const dz of [-3.4, -2.4, 2.4, 3.4]) out.props.cones.push({ x: c.maxX + 0.9, z: midZ + dz });
  out.construction = {
    ...c, fences, skeleton: sk, columns, crane, pit,
    sign: { x: c.maxX + 0.25, z: midZ + gap / 2 + 2.2 },
    gate: { minX: c.maxX - 0.35, maxX: c.maxX + 0.35, minZ: midZ - gap / 2, maxZ: midZ + gap / 2 },
    guardPost: { x: c.maxX + 1.0, z: midZ, angle: 0 },
    guardAside: { x: c.maxX + 2.3, z: midZ + gap / 2 + 0.6, angle: Math.PI / 2 },
  };
  out.areas.push({ key: 'tama38Site', ...c });
}

/** Meir Park: lawn, cross paths, ficus trees, benches. @param {Ctx} ctx @param {Rect} inner */
export function buildPark(ctx, inner) {
  const { out, R, rng, L, solid } = ctx;
  out.pads.push({ ...inner, y: L.curbH, surface: 'grass' });
  const cx = (inner.minX + inner.maxX) / 2, cz = (inner.minZ + inner.maxZ) / 2;
  out.pads.push({ minX: cx - 2, maxX: cx + 2, minZ: inner.minZ, maxZ: inner.maxZ, y: L.curbH, surface: 'plaza' });
  out.pads.push({ minX: inner.minX, maxX: inner.maxX, minZ: cz - 2, maxZ: cz + 2, y: L.curbH, surface: 'plaza' });
  const placed = [];
  for (let tries = 0; tries < 400 && placed.length < 34; tries++) {
    const x = R(inner.minX + 2, inner.maxX - 2), z = R(inner.minZ + 2, inner.maxZ - 2);
    if (Math.abs(x - cx) < 3.8 || Math.abs(z - cz) < 3.8) continue;
    if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < 6)) continue;
    placed.push({ x, z });
    out.props.trees.push({ x, z, s: 1 + rng() * 0.7 });
    solid(x - 0.35, x + 0.35, z - 0.35, z + 0.35, 4, 'tree');
  }
  for (const d of [8, 16, 24]) {
    for (const sgn of [-1, 1]) {
      out.props.benches.push({ x: cx + 2.7, z: cz + sgn * d, angle: Math.PI });
      out.props.benches.push({ x: cx - 2.7, z: cz + sgn * d, angle: 0 });
      out.props.benches.push({ x: cx + sgn * d, z: cz + 2.7, angle: -Math.PI / 2 });
    }
  }
  out.areas.push({ key: 'meirPark', ...inner });
}

/** Dizengoff Square: plaza, kinetic fountain, palms, benches, the kiosk. @param {Ctx} ctx @param {Rect} inner */
export function buildSquare(ctx, inner) {
  const { out, L, solid } = ctx;
  const w = inner.maxX - inner.minX, d = inner.maxZ - inner.minZ;
  const cw = w / Math.round(w / L.lotSize), cd = d / Math.round(d / L.lotSize);
  buildLots(ctx, inner, { towerChance: 0.12, only: (ix, iz, nx, nz) => ix === nx - 1 || iz === nz - 1 });
  const plaza = { minX: inner.minX, maxX: inner.maxX - cw, minZ: inner.minZ, maxZ: inner.maxZ - cd };
  out.pads.push({ ...plaza, y: L.curbH, surface: 'plaza' });
  const fx = (plaza.minX + plaza.maxX) / 2, fz = (plaza.minZ + plaza.maxZ) / 2;
  out.fountain = { x: fx, z: fz, r: 4.2 };
  solid(fx - 3.4, fx + 3.4, fz - 3.4, fz + 3.4, 3, 'fountain');
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const x = fx + Math.cos(a) * 14, z = fz + Math.sin(a) * 14;
    out.props.palms.push({ x, z, s: 0.9 + (k % 3) * 0.12 });
    solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 7, 'palm');
  }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const x = fx + Math.cos(a) * 8.5, z = fz + Math.sin(a) * 8.5;
    out.props.benches.push({ x, z, angle: Math.atan2(fz - z, fx - x) });
  }
  const kx = plaza.minX + 4.5, kz = plaza.minZ + 4.5;
  out.kiosks.push({ x: kx, z: kz, angle: Math.atan2(-kz, -kx), y: L.curbH });
  solid(kx - 1.7, kx + 1.7, kz - 1.7, kz + 1.7, 3.2, 'kiosk');
  out.areas.push({ key: 'dizengoffSquare', ...plaza });
}

/** Café tables and white plastic chairs on the Dizengoff sidewalk (no colliders). @param {Ctx} ctx */
export function buildCafe(ctx) {
  const { out, L } = ctx;
  const zc = L.cafeZone;
  const x = (zc.minX + zc.maxX) / 2 + 0.3;
  for (let z = zc.minZ + 1.5; z < zc.maxZ - 1; z += 3.4) {
    if (Math.abs(z - L.spawns.crew.avi.z) < 1.4) continue; // leave room where Avi spawns
    out.props.tables.push({ x, z });
    out.props.umbrellas.push({ x, z });
    out.props.chairs.push({ x, z: z - 0.8, angle: Math.PI / 2 });
    out.props.chairs.push({ x, z: z + 0.8, angle: -Math.PI / 2 });
  }
  out.areas.push({ key: 'cafe', ...zc });
}
