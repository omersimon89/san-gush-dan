// @ts-check
import { startServiceWorker } from './ui/appShell.js';
import { Hud } from './ui/Hud.js';
import { HE } from './ui/strings.he.js';

/*
 * Entry point. The HUD loads first (no three.js dependency) so we can show a Hebrew error
 * if the Three.js CDN can't be reached; the game itself is imported dynamically.
 */
const hud = new Hud(/** @type {HTMLElement} */ (document.getElementById('hud')));
hud.setLoading(HE.hud.loading);

try {
  // Imported models first (cars, protagonists); missing files just mean procedural models.
  const { loadAssets } = await import('./render/assets.js');
  await loadAssets();
  const { Game } = await import('./core/Game.js');
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
  const game = new Game(canvas, hud);
  hud.setLoading(null);
  game.start();
  startServiceWorker();
  if (['localhost', '127.0.0.1'].includes(location.hostname)) /** @type {any} */ (window).__game = game;
} catch (err) {
  console.error(err);
  hud.fatal(HE.hud.loadError);
}
