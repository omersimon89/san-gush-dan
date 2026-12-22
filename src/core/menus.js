// @ts-check
const BUY_KEYS = /** @type {const} */ (['buy1', 'buy2', 'buy3', 'buy4', 'buy5', 'buy6', 'buy7', 'buy8', 'buy9']);

/**
 * Menus freeze the game: the shop overlay (K shop, stores, job boards) and the pause screen. 1–9 picks a line, or walk
 * the list with ↑ / ↓ + Enter (a controller's D-pad and ✕, a tap); K / Esc / F / ○ closes. Runs once per frame.
 * @param {any} g the Game
 */
export function handleMenus(g) {
  const input = g.input, shop = g.shop;
  if (shop.open) {
    const pick = (i) => { const msg = shop.buy(i); if (msg) g.hud.toast(msg); };
    BUY_KEYS.forEach((k, i) => { if (shop.open && input.wasPressed(k)) pick(i); });
    if (input.wasPressed('menuUp')) shop.move(-1);
    if (input.wasPressed('menuDown')) shop.move(1);
    if (shop.open && input.wasPressed('menuOk')) pick(shop.cursor);
    if (input.wasPressed('shop') || input.wasPressed('pause') || input.wasPressed('interact') || input.wasPressed('menuBack')) shop.setOpen(false);
    input.endStep();
    return;
  }
  if (input.wasPressed('pause') || (g.paused && input.wasPressed('menuBack'))) { g.setPaused(!g.paused); input.consume('pause'); input.consume('menuBack'); }
  if (g.paused) {
    if (input.wasPressed('menuUp')) g.pauseMenu.move(-1);
    if (input.wasPressed('menuDown')) g.pauseMenu.move(1);
    if (input.wasPressed('newGame')) g.newGame();
    if (input.wasPressed('menuOk')) { g.pauseMenu.pick(); input.endStep(); }
  } else if (input.wasPressed('shop')) { shop.setOpen(true); input.endStep(); }
}
