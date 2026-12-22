// @ts-check
import { CONTROLS_HE } from './strings.controls.he.js';

/**
 * PURE: on-screen hints are written for the keyboard ("F — לעלות על מאזדה"). On a controller the key becomes the
 * button; on a touch screen the leading key goes away, because the prompt itself is the button.
 * Only a key that stands alone before " — ", inside "(F)", or before a known verb is touched, never letters inside words.
 * @param {string} text @param {'keys'|'pad'|'touch'} mode
 */
export function hintText(text, mode) {
  if (mode === 'keys' || !text) return text;
  const names = /** @type {Record<string, string>} */ (CONTROLS_HE.keyNames[mode]);
  if (mode === 'touch') text = text.replace(/^(?:F|Enter) — /, '');
  return text.replace(/(^|[\s(])(F|E|C|R|K|H|Enter)(?= — |\)| מחליף| מפעיל| להחלפה| כשמגיע)/g, (_, pre, key) => pre + (names[key] ?? key));
}
