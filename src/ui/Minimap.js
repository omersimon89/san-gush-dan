// @ts-check
/**
 * The mini-map (bottom-left): a 2D canvas drawn once from the layout data, then shown rotated around the player
 * (the camera's forward is up). M toggles the big map: the whole country, north up, with region names.
 * Icons: 🧆 falafel = health, 🪑 white plastic chair = weapons + ammo, 🔶 orange cone = construction / hazards.
 */
import { BACKGROUND, REGIONS, SEAS } from '../world/regions.js';
import { HE } from './strings.he.js';
import { layoutLabels } from './labelLayout.js';

const CONFIG = {
  scale: 1,            // pixels per meter in the pre-rendered map (the country is 1 x 2.5 km)
  radius: 95,          // meters shown from the center of the mini-map
  size: 210,           // CSS pixels
  colors: {
    outside: '#d9c08c', road: '#5a5f66', highway: '#3e4248', sidewalk: '#e7e1d4', plaza: '#efe6d2', grass: '#9fcf7a',
    sand: '#e4ca93', salt: '#f4f2ec', dirt: '#8a6a4a', seabed: '#5fc8c0', building: '#fbf7ee', buildingEdge: '#c9bfae',
    tower: '#6f9cc4', water: '#5fc8c0', flood: 'rgba(120, 100, 60, 0.65)', jersey: '#cfcfcf',
    field: '#a9cf7e', snowy: '#f2f5f8', sea: '#3fa7d6', deadSea: '#7fd3c8', mud: '#6b4e36', ice: '#cfe8f5', container: '#c0392b', hill: 'rgba(60, 90, 40, 0.18)',
    censored: '#111111', censoredBar: '#2a2a2a', censoredRoad: '#4a4a4a', base: '#556b2f', airside: '#d62828', cable: '#b23a2e',
  },
  icons: { falafel: '🧆', chair: '🪑', cash: '💵', bakery: '🥐', kayak: '🛶', crater: '🔶', helipad: '🚁', hazard: '🔶', boar: '🐗', king: '👑', garage: '🔧', plane: '✈️', base: '🪖', jetski: '🚤', volcano: '🌋', dino: '🦖', alien: '👽', ufo: '🛸',
    fuel: '⛽', camera: '📷', checkpoint: '🚧', runway: '🛫', mall: '🛍️', ramon: '🏜️', lake: '⛵', hills: '⛰️', gate: '🚧',
    marina: '⛵', chimney: '🏭', ruins: '🏛️', cinema: '🎬', science: '🔬', port: '🚢', camp: '🐪', observatory: '🔭', dunes: '🏁', park: '🌳', fountain: '⛲',
    gardens: '🌺', wall: '🕯️', summit: '🏔️', cable: '🚡' },
  /** Big-map names: font size (CSS px; `minor` = the expansion's towns), how far from the edge, the gap kept between two names. */
  label: { size: 14, minor: 11, margin: 6, gap: 3 },
};

/** The expansion's landmarks as map icons (fixed, so worked out once). @param {any} L @returns {{x:number, z:number, icon:string}[]} */
export function landmarkIcons(L) {
  const mid = (r) => ({ x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 });
  const out = [], S = L.sharon ?? {}, F = L.shfela ?? {}, N = L.negev;
  const add = (p, icon) => { if (p) out.push({ ...p, icon }); };
  if (S.marina) add(mid(S.marina.plaza), 'marina');
  if (S.raanana) add(mid(S.raanana.park), 'park');
  if (S.netanya) add(S.netanya.fountain, 'fountain');
  if (S.hadera) add(S.hadera.chimneys[1], 'chimney');
  if (S.caesarea) add({ x: S.caesarea.theater.x, z: S.caesarea.theater.z }, 'ruins');
  if (F.cinema) add(mid(F.cinema), 'cinema');
  if (F.campus) add(F.campus.tower, 'science');
  for (const a of L.areas) if (a.key === 'ashdodPort') add(mid(a), 'port');
  if (L.haifaGardens) add({ x: L.haifaGardens.shrine.x, z: L.haifaGardens.shrine.z }, 'gardens');
  if (L.westernWall) add(mid(L.westernWall.plaza), 'wall');
  if (L.cableCar) add(mid(L.cableCar.lower), 'cable');
  for (const s of L.terrain ?? []) if (s.key === 'hermon' && s.parts?.[0]) add({ x: s.parts[0].x, z: s.parts[0].z }, 'summit');
  if (N) { add(N.fire, 'camp'); if (N.observatory) add(N.observatory.dome, 'observatory'); if (N.jumps?.length) add(mid(N.jumps[1].kick), 'dunes'); }
  return out.map((m) => ({ x: m.x, z: m.z, icon: m.icon }));
}

export class Minimap {
  /** @param {HTMLCanvasElement} canvas @param {any} layout */
  constructor(canvas, layout) {
    this.canvas = canvas;
    this.layout = layout;
    this.big = false;
    this.small = CONFIG.size; // the corner map's size (smaller on phones)
    this.base = this.#prerender(layout);
    this.censored = layout.petahTikva ? this.#censoredLayer(layout.petahTikva) : null;
    this.marks = landmarkIcons(layout);
    this.ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
    this.frame = 0;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const B = this.layout.bounds;
    const ratio = (B.maxX - B.minX) / (B.maxZ - B.minZ);
    const h = this.big ? Math.min(window.innerHeight * 0.9, window.innerWidth * 0.86 / ratio) : this.small;
    const w = this.big ? h * ratio : this.small;
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.classList.toggle('big', this.big);
  }

  /** @param {number} px corner size; 0 = the normal one */
  setSize(px) { this.small = px || CONFIG.size; this.resize(); }

  toggle() { this.big = !this.big; this.resize(); }

  #prerender(L) {
    const S = CONFIG.scale, C = CONFIG.colors, B = L.bounds;
    const c = document.createElement('canvas');
    c.width = Math.ceil((B.maxX - B.minX) * S); c.height = Math.ceil((B.maxZ - B.minZ) * S);
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    const rect = (r, color) => { g.fillStyle = color; g.fillRect((r.minX - B.minX) * S, (r.minZ - B.minZ) * S, (r.maxX - r.minX) * S, (r.maxZ - r.minZ) * S); };
    g.fillStyle = C.outside; g.fillRect(0, 0, c.width, c.height);
    for (const bg of [...BACKGROUND].reverse()) rect(bg, C[bg.surface] ?? C.outside); // the first entry wins
    for (const t of L.terrain ?? []) { g.fillStyle = C.hill; g.beginPath(); g.ellipse(((t.minX + t.maxX) / 2 - B.minX) * S, ((t.minZ + t.maxZ) / 2 - B.minZ) * S, (t.maxX - t.minX) * S * 0.42, (t.maxZ - t.minZ) * S * 0.42, 0, 0, Math.PI * 2); g.fill(); }
    for (const gr of L.groves ?? []) rect(gr, gr.kind === 'citrus' ? 'rgba(200, 140, 40, 0.35)' : 'rgba(60, 100, 45, 0.35)'); // olive / citrus / eucalyptus
    for (const w of L.water) rect(w, w.look === 'mud' ? C.mud : w.salty ? C.deadSea : C.sea);
    for (const r of L.roads) {
      const h = r.width / 2;
      rect(r.axis === 'z' ? { minX: r.c - h, maxX: r.c + h, minZ: r.min, maxZ: r.max } : { minX: r.min, maxX: r.max, minZ: r.c - h, maxZ: r.c + h }, r.highway ? C.highway : C.road);
    }
    const order = ['sand', 'sidewalk', 'salt', 'grass', 'plaza', 'dirt', 'ice'];
    for (const s of order) for (const p of L.pads) if (p.surface === s) rect(p, C[s] ?? C.sidewalk);
    for (const j of L.jersey) rect(j, C.jersey);
    g.lineWidth = 1;
    for (const b of L.buildings) { rect(b, C.building); g.strokeStyle = C.buildingEdge; g.strokeRect((b.minX - B.minX) * S, (b.minZ - B.minZ) * S, (b.maxX - b.minX) * S, (b.maxZ - b.minZ) * S); }
    for (const t of L.towers) {
      if (t.kind === 'box') rect(t, t.style === 'mall' ? '#e9e4d8' : C.tower);
      else { g.fillStyle = C.tower; g.beginPath(); g.arc((t.x - B.minX) * S, (t.z - B.minZ) * S, t.r * S * (t.kind === 'tri' ? 0.8 : 1), 0, Math.PI * 2); g.fill(); }
    }
    for (const k of L.containers ?? []) rect({ minX: k.x - k.len / 2, maxX: k.x + k.len / 2, minZ: k.z - k.w / 2, maxZ: k.z + k.w / 2 }, k.color);
    if (L.eilatMall) rect(L.eilatMall, '#f1e3c8');
    if (L.dizCenter) for (const w of L.dizCenter.wings) rect(w, '#e9e4d8');
    g.fillStyle = '#1a1410';
    for (const s of L.sinkholes) { g.beginPath(); g.arc((s.x - B.minX) * S, (s.z - B.minZ) * S, s.r * S, 0, Math.PI * 2); g.fill(); }
    const outline = (r, color, dash = []) => {
      g.setLineDash(dash); g.strokeStyle = color; g.lineWidth = 3;
      g.strokeRect((r.minX - B.minX) * S, (r.minZ - B.minZ) * S, (r.maxX - r.minX) * S, (r.maxZ - r.minZ) * S);
      g.setLineDash([]);
    };
    for (const b of L.bases ?? []) outline(b.rect, C.base);
    if (L.airport?.airside) outline(L.airport.airside, C.airside, [8, 6]);
    if (L.cableCar) { // the Hermon cable car's line, station to summit
      const [a, b] = L.cableCar.anchors;
      g.setLineDash([4, 3]); g.strokeStyle = C.cable; g.lineWidth = 2;
      g.beginPath(); g.moveTo((a.x - B.minX) * S, (a.z - B.minZ) * S); g.lineTo((b.x - B.minX) * S, (b.z - B.minZ) * S); g.stroke();
      g.setLineDash([]);
    }
    return c;
  }

  /**
   * Petah Tikva redacted (drawn over the map only while you're inside it; from outside it's an ordinary city):
   * a black block with black bars, only its streets show through. Its own small canvas, in world meters.
   */
  #censoredLayer(P) {
    const C = CONFIG.colors, R = P.rect, c = document.createElement('canvas');
    c.width = Math.ceil(R.maxX - R.minX); c.height = Math.ceil(R.maxZ - R.minZ);
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    const rect = (r, color) => { g.fillStyle = color; g.fillRect(r.minX - R.minX, r.minZ - R.minZ, r.maxX - r.minX, r.maxZ - r.minZ); };
    rect(R, C.censored);
    g.fillStyle = C.censoredBar;
    for (let z = R.minZ + 3; z < R.maxZ - 2; z += 9) g.fillRect(0, z - R.minZ, c.width, 3);
    for (const r of [P.main, P.cross]) { const h = r.width / 2; rect(r.axis === 'z' ? { minX: r.c - h, maxX: r.c + h, minZ: Math.max(R.minZ, r.min), maxZ: Math.min(R.maxZ, r.max) } : { minX: Math.max(R.minX, r.min), maxX: Math.min(R.maxX, r.max), minZ: r.c - h, maxZ: r.c + h }, C.censoredRoad); }
    return c;
  }

  /**
   * The big map's region and sea names, measured and placed so none is cut off at the edge or sits on another
   * (ui/labelLayout.js). Drawn in screen pixels (crisp at any zoom), on top of the map.
   * @param {CanvasRenderingContext2D} g @param {number} k map units → canvas pixels @param {boolean} inPT
   */
  #labels(g, k, inPT) {
    const B = this.layout.bounds, C = CONFIG.label, dpr = this.canvas.width / parseFloat(this.canvas.style.width || '1');
    const fontOf = (/** @type {number} */ px) => `800 ${px}px Rubik, Heebo, Assistant, sans-serif`;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    // The big regions first (they win the space), then the smaller towns.
    const all = [...REGIONS, ...SEAS].sort((a, b) => +!!(/** @type {any} */ (a).minor) - +!!(/** @type {any} */ (b).minor));
    const items = all.map((r) => {
      const text = HE.regions[r.key === 'petahTikva' && !inPT ? 'petahTikvaOutside' : r.key] ?? r.key;
      const size = (/** @type {any} */ (r).minor ? C.minor : C.size) * dpr;
      g.font = fontOf(size);
      return { text, size, x: (r.label.x - B.minX) * k, z: (r.label.z - B.minZ) * k, w: g.measureText(text).width + size * 0.5, h: size * 1.25 };
    });
    const placed = layoutLabels(items, { minX: 0, maxX: this.canvas.width, minZ: 0, maxZ: this.canvas.height }, { margin: C.margin * dpr, gap: C.gap * dpr });
    g.lineJoin = 'round';
    placed.forEach((p, i) => {
      const it = items[i];
      g.font = fontOf(it.size);
      g.lineWidth = it.size * 0.28; g.strokeStyle = 'rgba(0, 0, 0, 0.78)'; g.strokeText(it.text, p.x, p.z);
      g.fillStyle = it.size < C.size * dpr ? '#fff3c4' : '#ffffff'; g.fillText(it.text, p.x, p.z);
    });
    g.restore();
  }

  /** @param {any} game */
  draw(game) {
    if (++this.frame % 2 && !this.big) return; // 30 fps is plenty
    const g = this.ctx, cv = this.canvas, L = this.layout, B = L.bounds, S = CONFIG.scale;
    const p = game.crew.active, door = game.interiors?.inside?.door;
    // Indoors, the map shows you at the building's door.
    const src = door ? { x: door.x, z: door.z, angle: p.body.angle } : p.vehicle ? p.vehicle.body : p.body;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    // World → canvas transform.
    let k;
    if (this.big) {
      k = Math.min(cv.width / (B.maxX - B.minX), cv.height / (B.maxZ - B.minZ));
      g.setTransform(k, 0, 0, k, -B.minX * k, -B.minZ * k);
    } else {
      k = cv.width / 2 / CONFIG.radius;
      g.translate(cv.width / 2, cv.height / 2);
      g.rotate(-Math.PI / 2 - game.cameraRig.yaw);
      g.scale(k, k);
      g.translate(-src.x, -src.z);
    }
    g.imageSmoothingEnabled = true;
    g.drawImage(this.base, B.minX, B.minZ, this.base.width / S, this.base.height / S);
    const cz = game.censored, inPT = !!(cz?.inside && this.censored);
    if (inPT) g.drawImage(/** @type {HTMLCanvasElement} */ (this.censored), L.petahTikva.rect.minX, L.petahTikva.rect.minZ);
    // Flood water.
    if (game.water.flood > 0.01) { g.fillStyle = CONFIG.colors.flood; for (const z of game.water.zones) g.fillRect(z.minX, z.minZ, z.maxX - z.minX, z.maxZ - z.minZ); }
    const px = 1 / k; // one screen pixel in meters
    const dot = (x, z, r, color, ring = '#ffffff') => {
      g.beginPath(); g.arc(x, z, r * px, 0, Math.PI * 2); g.fillStyle = color; g.fill();
      g.lineWidth = 1.5 * px; g.strokeStyle = ring; g.stroke();
    };
    const icon = (x, z, ch, size = 13) => {
      g.save(); g.translate(x, z);
      if (!this.big) g.rotate(Math.PI / 2 + game.cameraRig.yaw); // keep icons upright
      g.font = `${size * px}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 0, 0);
      g.restore();
    };
    const I = CONFIG.icons;
    for (const it of game.pickups.items) if (it.active !== false && !it.taken) icon(it.x, it.z, I[it.type] ?? '•', 11);
    if (L.crater) { const c = L.crater.pit; icon((c.minX + c.maxX) / 2, (c.minZ + c.maxZ) / 2, I.crater, 14); }
    for (const a of L.areas) if (a.key === 'tama38Site') icon((a.minX + a.maxX) / 2, (a.minZ + a.maxZ) / 2, I.hazard, 13);
    for (const s of game.hazards.sudden) if (s.open) icon(s.x, s.z, I.hazard, 12);
    for (const b of game.boars.list) if (b.rig.root.visible) icon(b.x, b.z, I.boar, 11);
    if (game.king.active) icon(game.king.x, game.king.z, I.king, 13);
    // Petah Tikva is "פתח תקווה" from outside and "[מצונזר]" once you're in.
    if (inPT) {
      for (const v of L.petahTikva.volcanoes) icon(v.x, v.z, I.volcano, 14);
      for (const d of cz.dinos) icon(d.x, d.z, I.dino, d.kind === 'raptor' ? 10 : 14);
      for (const a of cz.aliens) icon(a.x, a.z, I.alien, 9);
      for (const u of cz.ufos) icon(u.rig.root.position.x, u.rig.root.position.z, I.ufo, 13);
    }
    const ev = game.events.active;
    if (ev?.key === 'pastry' && ev.zone) icon((ev.zone.minX + ev.zone.maxX) / 2, (ev.zone.minZ + ev.zone.maxZ) / 2, I.bakery, 18);
    if (ev?.key === 'flood') for (const v of ev.kayaks) if (!v.driver) icon(v.body.x, v.body.z, I.kayak, 15);
    if (ev?.key === 'yomKippur') for (const r of ev.riders) dot(r.x, r.z, 1.6, '#ffffff', '#1d70b8');
    // Garages, safehouses, free planes.
    for (const s of game.stores.mapIcons()) if (s.kind === 'garage') icon(s.x, s.z, I.garage, 13);
    for (const h of game.safehouses.mapIcons()) icon(h.x, h.z, h.icon, 14);
    for (const pl of game.planes.list) if (!pl.driver && pl.body.alive) icon(pl.body.x, pl.body.z, I.plane, 13);
    for (const b of L.bases ?? []) icon((b.rect.minX + b.rect.maxX) / 2, (b.rect.minZ + b.rect.maxZ) / 2, I.base, 15);
    // The newer regions, the highways (stops, cameras, manned checkpoints), the runway, the malls' doors.
    if (L.ramon) icon(L.ramon.crater.x, L.ramon.crater.z - 30, I.ramon, 16);
    if (L.galilee) icon((L.galilee.lake.minX + L.galilee.lake.maxX) / 2, (L.galilee.lake.minZ + L.galilee.lake.maxZ) / 2 + 20, I.lake, 15);
    if (L.jerusalem) icon((L.jerusalem.city.minX + L.jerusalem.city.maxX) / 2, L.jerusalem.city.minZ + 20, I.hills, 15);
    for (const m of this.marks) icon(m.x, m.z, I[m.icon], 14);
    for (const h of game.highway?.mapIcons() ?? []) icon(h.x, h.z, I[h.kind], h.kind === 'camera' ? 10 : 13);
    if (L.airport) { const r = L.airport.runway; icon((r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2, I.runway, 16); if (L.airport.gate) icon(L.airport.gate.x, L.airport.gate.z + 4, I.gate, 11); }
    for (const it of game.interiors?.list ?? []) if (it.spec.stores?.length && !it.spec.house) icon(it.door.x, it.door.z, I.mall, 12);
    for (const v of game.vehicles) if (v.spec.id === 'jetski' && !v.driver) icon(v.body.x, v.body.z, I.jetski, 12);
    // Missions and jobs: start markers, or the current objective (pinned to the rim when it's off the mini-map).
    for (const m of [...game.missions.mapIcons(), ...(game.missions.runner ? [] : game.jobs.mapIcons())]) {
      let x = m.x, z = m.z;
      const dx = x - src.x, dz = z - src.z, d = Math.hypot(dx, dz), rim = CONFIG.radius * 0.88;
      if (!this.big && d > rim) { x = src.x + (dx / d) * rim; z = src.z + (dz / d) * rim; }
      if (m.target) dot(x, z, 7, '#8bd450', '#1b1b1b');
      icon(x, z, m.icon, m.target ? 14 : 16);
    }
    // Police: blinking red/blue.
    const blink = Math.floor(game.time * 4) % 2 === 0;
    for (const v of game.police.units) dot(v.body.x, v.body.z, 4, blink ? '#e63946' : '#2a6bff');
    for (const o of game.police.officers) dot(o.x, o.z, 2.6, o.kind === 'inspector' ? '#ffb703' : '#2a6bff');
    // Crew vehicles and crew.
    for (const v of game.vehicles) if (v.owner && !v.driver) dot(v.body.x, v.body.z, 3.2, '#8bd450', '#1b1b1b');
    for (const m of game.crew.players) {
      if (m === p) continue;
      const b = m.vehicle ? m.vehicle.body : m.body;
      dot(b.x, b.z, 4, '#ffb703', '#1b1b1b');
    }
    // The player: an arrow pointing where they face.
    const playerArrow = () => {
    g.save(); g.translate(src.x, src.z); g.rotate(src.angle); g.scale(px, px);
    g.beginPath(); g.moveTo(9, 0); g.lineTo(-6, -6); g.lineTo(-3, 0); g.lineTo(-6, 6); g.closePath();
    g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#1b1b1b'; g.stroke();
    g.restore();
    };
    playerArrow();
    if (this.big) this.#labels(g, k, inPT);
  }
}
