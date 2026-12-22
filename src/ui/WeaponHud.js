// @ts-check
import { WEAPONS } from '../data/weapons.js';
import { HE } from '../ui/strings.he.js';

/** Game state → what the weapon panel shows. @param {any} g */
export function weaponView(g) {
  const A = g.weapons.arsenal, p = g.crew.active, id = A.current, s = WEAPONS[id];
  let ammo = '∞';
  if (id === 'boxa') ammo = `${Math.floor(A.battery)}%`;
  else if (id === 'chair') ammo = `${g.crew.chairs}`; // the swing is free; the number is chairs left to throw
  else if (Number.isFinite(A.ammo[id])) ammo = `${A.ammo[id]}`;
  return {
    show: !p.vehicle && !p.down,
    id, icon: s.icon, name: HE.weapons[id], ammo, empty: A.ready() === 'empty',
    owned: WEAPONS.order.map((w) => A.owned.has(w)),
    aiming: g.input.locked || g.input.mode === 'touch' || p.aimT > 0,
    cooling: A.cooldown > 0.15,
    at: crosshairAt(g),
  };
}

/** Screen position (percent) of the aim point. */
function crosshairAt(g) {
  const p = g.weapons.aimPoint(), cam = g.renderer.camera;
  const v = { x: p.x, y: p.y, z: p.z, w: 1 }, mv = cam.matrixWorldInverse.elements, pr = cam.projectionMatrix.elements;
  const mul = (e, a) => ({
    x: e[0] * a.x + e[4] * a.y + e[8] * a.z + e[12] * a.w, y: e[1] * a.x + e[5] * a.y + e[9] * a.z + e[13] * a.w,
    z: e[2] * a.x + e[6] * a.y + e[10] * a.z + e[14] * a.w, w: e[3] * a.x + e[7] * a.y + e[11] * a.z + e[15] * a.w,
  });
  const c = mul(pr, mul(mv, v));
  if (!(c.w > 0.01)) return { x: 50, y: 40 };
  return { x: Math.round((c.x / c.w * 0.5 + 0.5) * 1000) / 10, y: Math.round((0.5 - c.y / c.w * 0.5) * 1000) / 10 };
}

/** The bottom-right weapon panel and the crosshair. Writes the DOM only when something changed. */
export class WeaponHud {
  constructor() {
    const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
    this.el = { panel: $('weapon-panel'), icon: $('weapon-icon'), name: $('weapon-name'), ammo: $('weapon-ammo'), strip: $('weapon-strip'), cross: $('crosshair') };
    this.last = '';
    this.el.strip.innerHTML = WEAPONS.order.map((w, i) => `<span data-w="${w}">${WEAPONS[w].icon}<sub>${i + 1}</sub></span>`).join('');
    this.slots = [...this.el.strip.children];
  }

  /** @param {ReturnType<typeof weaponView>} v */
  update(v) {
    const key = JSON.stringify(v);
    if (key === this.last) return;
    this.last = key;
    const e = this.el;
    e.panel.hidden = !v.show;
    e.cross.hidden = !(v.show && v.aiming);
    e.cross.classList.toggle('cool', v.cooling);
    e.cross.style.left = v.at.x + '%'; e.cross.style.top = v.at.y + '%';
    e.icon.textContent = v.icon;
    e.name.textContent = v.name;
    e.ammo.textContent = v.ammo;
    e.ammo.classList.toggle('empty', v.empty);
    this.slots.forEach((s, i) => {
      s.classList.toggle('owned', v.owned[i]);
      s.classList.toggle('current', WEAPONS.order[i] === v.id);
    });
  }
}
