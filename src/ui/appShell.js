// @ts-check
import { CONTROLS_HE } from './strings.controls.he.js';

/*
 * Running as an app: the service worker (sw.js: offline play), the install button, full screen.
 * Imported first by main.js, so the browser's install event isn't missed.
 */
const CONFIG = {
  /** The worker stays off on the dev server, so edited modules always reload; add ?sw to try it there. */
  devHosts: ['localhost', '127.0.0.1'],
  resourceBuffer: 2000,
};

export const isTouchDevice = () => matchMedia('(pointer: coarse)').matches;
const standalone = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches || !!(/** @type {any} */ (navigator).standalone);
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const installer = {
  /** @type {any} Chrome / Edge / Android: the saved install event */ event: null,
  installed: standalone() && !document.fullscreenElement,
  /** @type {() => void} */ onChange: () => {},
  /** Opens the browser's install dialog, or says where the browser keeps it. @param {(text:string) => void} say */
  async install(say) {
    if (!this.event) { say(isIOS() ? CONTROLS_HE.install.ios : CONTROLS_HE.install.other); return; }
    const e = this.event;
    this.event = null; // one use only
    e.prompt();
    await e.userChoice;
  },
};

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installer.event = e; installer.onChange(); });
window.addEventListener('appinstalled', () => { installer.installed = true; installer.onChange(); });

export const canFullscreen = () => !!document.fullscreenEnabled && (isFullscreen() || !matchMedia('(display-mode: fullscreen)').matches);
export const isFullscreen = () => !!document.fullscreenElement;

export async function toggleFullscreen() {
  try {
    if (isFullscreen()) { await document.exitFullscreen(); return; }
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    if (isTouchDevice()) await /** @type {any} */ (screen.orientation)?.lock?.('landscape');
  } catch { /* refused, or no orientation lock: fine */ }
}

performance.setResourceTimingBufferSize?.(CONFIG.resourceBuffer); // the default 250 would cut the list below

/** Start the worker and hand it everything this page loaded, so the next visit also works offline. */
export async function startServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (CONFIG.devHosts.includes(location.hostname) && !new URLSearchParams(location.search).has('sw')) return;
  try {
    await navigator.serviceWorker.register('sw.js');
    const reg = await navigator.serviceWorker.ready;
    const urls = performance.getEntriesByType('resource').map((r) => r.name);
    reg.active?.postMessage({ type: 'keep', urls: [...new Set([new URL('./', location.href).href, ...urls])] });
  } catch (err) { console.warn('service worker:', err); }
}
