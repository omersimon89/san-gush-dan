// @ts-check
import { SPEAKERS, MISSION_UI } from './strings.missions.he.js';
import { hintText } from './controlHints.js';
import { DIALOGUE } from '../data/missions.js';

/**
 * Mission dialogue as a messaging-app chat (right side of the screen). The game keeps running:
 * it's a phone conversation. Each line shows "typing…" first, then the message. Enter skips the rest.
 */
const CREW = new Set(['avi', 'daniel', 'hezi', 'chop']);

export class Dialogue {
  /** @param {HTMLElement} el */
  constructor(el) {
    this.el = el;
    /** @type {[string, string][]} */
    this.lines = [];
    this.i = 0;
    this.t = 0;
    this.typing = false;
    /** @type {(() => void) | null} */
    this.onDone = null;
    /** @type {((speaker:string) => void) | null} called as each message lands (for the pop sound) */
    this.onMessage = null;
    this.el.hidden = true;
  }

  get active() { return this.lines.length > 0; }

  /** @param {[string, string][]} lines @param {() => void} onDone */
  play(lines, onDone) {
    this.stop();
    this.lines = lines; this.i = 0; this.onDone = onDone;
    this.el.replaceChildren();
    const hint = document.createElement('div');
    hint.className = 'chat-skip'; hint.textContent = hintText(MISSION_UI.skip, /** @type {any} */ (document.getElementById('hud')?.dataset.mode ?? 'keys'));
    this.el.append(hint);
    this.el.hidden = false;
    this.#startLine();
  }

  /** End without calling onDone (mission failed). */
  stop() {
    this.lines = []; this.onDone = null;
    this.el.hidden = true;
  }

  /** Jump to the end. */
  skip() {
    if (!this.active) return;
    const done = this.onDone;
    this.stop();
    done?.();
  }

  #startLine() {
    const [who] = this.lines[this.i];
    this.typing = true;
    this.t = DIALOGUE.typing;
    this.typingEl = this.#bubble(who, '…', 'typing');
  }

  #bubble(who, text, extra = '') {
    const sp = SPEAKERS[who] ?? { name: who, avatar: '💬' };
    const row = document.createElement('div');
    row.className = `chat-msg ${CREW.has(who) ? 'me' : 'them'} ${extra}`;
    const av = document.createElement('span'); av.className = 'chat-avatar'; av.textContent = sp.avatar;
    const body = document.createElement('div'); body.className = 'chat-body';
    const name = document.createElement('div'); name.className = 'chat-name'; name.textContent = sp.name;
    const msg = document.createElement('div'); msg.className = 'chat-text'; msg.textContent = text;
    body.append(name, msg); row.append(av, body);
    this.el.append(row);
    while (this.el.querySelectorAll('.chat-msg').length > 4) this.el.querySelector('.chat-msg')?.remove();
    return row;
  }

  /** @param {number} dt real seconds */
  update(dt) {
    if (!this.active) return;
    if ((this.t -= dt) > 0) return;
    if (this.typing) {
      const [who, text] = this.lines[this.i];
      this.typingEl?.remove();
      this.#bubble(who, text);
      this.onMessage?.(who);
      this.typing = false;
      this.t = Math.min(DIALOGUE.max, Math.max(DIALOGUE.min, text.length * DIALOGUE.perChar));
      return;
    }
    if (++this.i >= this.lines.length) { this.skip(); return; }
    this.#startLine();
  }
}
