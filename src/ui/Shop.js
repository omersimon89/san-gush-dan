// @ts-check
import { HE, fill } from './strings.he.js';

/**
 * The menu overlay: the Kombina shop (K), the stores (clothes, gear, food, garage) and the job boards all use it.
 * The game is paused while it's open; 1–9 picks a line (or ↑ / ↓ + Enter, a tap, a controller), K / Esc / F closes.
 *
 * @typedef {{name:string, desc:string, status:string, state:string}} MenuLine  state: CSS class ('ok', 'owned', 'tier', 'short')
 * @typedef {{title:string, balance:() => string, lines:() => MenuLine[], pick:(i:number) => string, hint:string, closeOnPick?:boolean}} MenuProvider
 */
export class Shop {
  /** @param {HTMLElement} el @param {import('../systems/Unlocks.js').Unlocks} unlocks @param {import('../systems/Kombina.js').Kombina} kombina */
  constructor(el, unlocks, kombina) {
    this.el = el;
    this.open = false;
    this.cursor = 0;
    /** @type {'keys'|'pad'|'touch'} which device's closing hint to show */ this.mode = 'keys';
    /** Set by Game: a tapped line / the ✕. @type {(i:number) => void} */
    this.onPick = () => {};
    el.addEventListener('click', (e) => {
      const t = /** @type {HTMLElement} */ (e.target);
      if (t.closest('.shop-close')) { this.setOpen(false); return; }
      const li = t.closest('.shop-item');
      if (li) { this.cursor = [...(li.parentElement?.children ?? [])].indexOf(li); this.onPick(this.cursor); }
    });
    /** The Kombina shop (K). @type {MenuProvider} */
    this.kombinaShop = unlockMenu(unlocks, kombina);
    /** @type {MenuProvider} */
    this.provider = this.kombinaShop;
  }

  /** @param {boolean} on @param {MenuProvider} [provider] what to show (default: the Kombina shop) */
  setOpen(on, provider = this.kombinaShop) {
    this.open = on;
    this.el.hidden = !on;
    if (on) { this.provider = provider; this.cursor = 0; this.render(); this.el.scrollTop = 0; }
  }

  /** @param {number} d */
  move(d) {
    const n = this.provider.lines().length;
    this.cursor = n ? (this.cursor + d + n) % n : 0;
    this.render();
    this.el.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  }

  /** @param {'keys'|'pad'|'touch'} mode */
  setMode(mode) { this.mode = mode; if (this.open) this.render(); }

  /** @param {number} index 0-based @returns {string} a toast for the result */
  buy(index) {
    if (index >= this.provider.lines().length) return '';
    const msg = this.provider.pick(index);
    if (this.provider.closeOnPick && msg) this.setOpen(false);
    else this.render();
    return msg;
  }

  render() {
    const P = this.provider, top = this.el.scrollTop;
    const head = document.createElement('div');
    head.className = 'shop-head';
    const h = document.createElement('h2'); h.textContent = P.title;
    const pts = document.createElement('div'); pts.className = 'shop-points';
    pts.innerHTML = P.balance();
    const close = document.createElement('button');
    close.type = 'button'; close.className = 'shop-close'; close.textContent = '✕'; close.tabIndex = -1; close.setAttribute('aria-label', HE.controls.close);
    head.append(h, pts, close);
    const list = document.createElement('ol');
    P.lines().forEach((line, i) => {
      const li = document.createElement('li');
      li.className = 'shop-item ' + line.state + (i === this.cursor ? ' sel' : '');
      li.innerHTML = `<span class="shop-key">${i + 1}</span><span class="shop-name"></span><span class="shop-desc"></span><span class="shop-status"></span>`;
      /** @type {HTMLElement} */ (li.querySelector('.shop-name')).textContent = line.name;
      /** @type {HTMLElement} */ (li.querySelector('.shop-desc')).textContent = line.desc;
      /** @type {HTMLElement} */ (li.querySelector('.shop-status')).textContent = line.status;
      list.append(li);
    });
    const hint = document.createElement('p'); hint.textContent = this.mode === 'keys' ? P.hint : HE.controls.menuHint[this.mode];
    this.el.replaceChildren(head, list, hint);
    this.el.scrollTop = top;
  }
}

/** The Kombina unlocks as a menu. @returns {MenuProvider} */
function unlockMenu(unlocks, kombina) {
  return {
    title: HE.shop.title,
    hint: HE.shop.hint,
    balance: () => `<bdi>${Math.floor(kombina.points)}</bdi> ${HE.hud.kombina} · ${HE.kombinaTiers[kombina.tier]}`,
    lines: () => unlocks.list.map((u) => {
      const state = unlocks.check(u.id), item = HE.shop.items[u.id];
      const status = state === 'owned' ? HE.shop.owned : state === 'tier' ? fill(HE.shop.needTier, { tier: HE.kombinaTiers[u.tier] }) : fill(HE.shop.cost, { n: u.cost });
      return { name: item.name, desc: item.desc, status, state };
    }),
    pick: (i) => {
      const u = unlocks.list[i];
      const r = unlocks.buy(u.id);
      if (r === 'ok') return fill(HE.shop.bought, { name: HE.shop.items[u.id].name });
      if (r === 'points') return HE.shop.cantAfford;
      if (r === 'tier') return fill(HE.shop.lockedTier, { tier: HE.kombinaTiers[u.tier] });
      return '';
    },
  };
}
