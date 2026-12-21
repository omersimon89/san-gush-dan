// @ts-check
import { HE, fill } from './strings.he.js';

/**
 * The menu overlay: the Kombina shop (K), the stores (clothes, gear, food, garage) and the job boards all use it.
 * The game is paused while it's open; 1–9 picks a line, K / Esc / F closes.
 *
 * @typedef {{name:string, desc:string, status:string, state:string}} MenuLine  state: CSS class ('ok', 'owned', 'tier', 'short')
 * @typedef {{title:string, balance:() => string, lines:() => MenuLine[], pick:(i:number) => string, hint:string, closeOnPick?:boolean}} MenuProvider
 */
export class Shop {
  /** @param {HTMLElement} el @param {import('../systems/Unlocks.js').Unlocks} unlocks @param {import('../systems/Kombina.js').Kombina} kombina */
  constructor(el, unlocks, kombina) {
    this.el = el;
    this.open = false;
    /** The Kombina shop (K). @type {MenuProvider} */
    this.kombinaShop = unlockMenu(unlocks, kombina);
    /** @type {MenuProvider} */
    this.provider = this.kombinaShop;
  }

  /** @param {boolean} on @param {MenuProvider} [provider] what to show (default: the Kombina shop) */
  setOpen(on, provider = this.kombinaShop) {
    this.open = on;
    this.el.hidden = !on;
    if (on) { this.provider = provider; this.render(); }
  }

  /** @param {number} index 0-based @returns {string} a toast for the result */
  buy(index) {
    if (index >= this.provider.lines().length) return '';
    const msg = this.provider.pick(index);
    if (this.provider.closeOnPick && msg) this.setOpen(false);
    else this.render();
    return msg;
  }

  render() {
    const P = this.provider;
    const head = document.createElement('div');
    head.className = 'shop-head';
    const h = document.createElement('h2'); h.textContent = P.title;
    const pts = document.createElement('div'); pts.className = 'shop-points';
    pts.innerHTML = P.balance();
    head.append(h, pts);
    const list = document.createElement('ol');
    P.lines().forEach((line, i) => {
      const li = document.createElement('li');
      li.className = 'shop-item ' + line.state;
      li.innerHTML = `<span class="shop-key">${i + 1}</span><span class="shop-name"></span><span class="shop-desc"></span><span class="shop-status"></span>`;
      /** @type {HTMLElement} */ (li.querySelector('.shop-name')).textContent = line.name;
      /** @type {HTMLElement} */ (li.querySelector('.shop-desc')).textContent = line.desc;
      /** @type {HTMLElement} */ (li.querySelector('.shop-status')).textContent = line.status;
      list.append(li);
    });
    const hint = document.createElement('p'); hint.textContent = P.hint;
    this.el.replaceChildren(head, list, hint);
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
