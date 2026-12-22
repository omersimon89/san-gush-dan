// @ts-check
import { CONTROLS_HE } from './strings.controls.he.js';
import { fill, HE } from './strings.he.js';
import { canFullscreen, isFullscreen, toggleFullscreen, installer } from './appShell.js';

const M = CONTROLS_HE.menu;

/** The buttons on the pause screen: mouse, touch, arrow keys + Enter, or a controller. */
export class PauseMenu {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.el = /** @type {HTMLElement} */ (document.getElementById('pause-menu'));
    this.cursor = 0;
    /** @type {{label:string, run:() => void}[]} */ this.items = [];
    this.el.addEventListener('click', (e) => {
      const b = /** @type {HTMLElement} */ (e.target).closest('button');
      if (b) { this.cursor = [...this.el.children].indexOf(b); this.pick(); }
    });
    document.addEventListener('fullscreenchange', () => { if (game.paused) this.render(); });
    installer.onChange = () => { if (game.paused) this.render(); };
  }

  open() { this.cursor = 0; this.render(); }

  /** @param {number} d */
  move(d) { this.cursor = (this.cursor + d + this.items.length) % this.items.length; this.render(); }

  pick() { this.items[this.cursor]?.run(); if (this.game.paused) this.render(); }

  render() {
    const g = this.game;
    this.items = [
      { label: M.resume, run: () => g.setPaused(false) },
      { label: M.help, run: () => { g.setPaused(false); g.hud.toggleHelp(); } },
      { label: fill(M.sound, { v: g.sound.muted ? M.off : M.on }), run: () => g.sound.toggle() },
      { label: fill(M.quality, { v: M.levels[g.renderer.quality] }), run: () => g.renderer.cycleQuality() },
      ...(canFullscreen() ? [{ label: isFullscreen() ? M.windowed : M.fullscreen, run: toggleFullscreen }] : []),
      ...(installer.installed ? [] : [{ label: M.install, run: () => installer.install((s) => g.hud.toast(s, 7000)) }]),
      { label: g.newGameArmed ? M.newGameSure : M.newGame, run: () => g.newGame() },
    ];
    this.el.replaceChildren(...this.items.map((it, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.tabIndex = -1; b.textContent = it.label; b.classList.toggle('sel', i === this.cursor);
      return b;
    }));
    this.el.setAttribute('aria-label', HE.hud.paused);
  }
}
