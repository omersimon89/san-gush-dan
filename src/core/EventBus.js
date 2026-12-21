// @ts-check
/** Minimal pub/sub. Systems talk through this instead of importing each other. */
export class EventBus {
  constructor() {
    /** @type {Map<string, Set<(payload: any) => void>>} */
    this.handlers = new Map();
  }

  /** @param {string} type @param {(payload: any) => void} fn @returns {() => void} unsubscribe */
  on(type, fn) {
    let set = this.handlers.get(type);
    if (!set) this.handlers.set(type, (set = new Set()));
    set.add(fn);
    return () => this.off(type, fn);
  }

  /** @param {string} type @param {(payload: any) => void} fn */
  off(type, fn) {
    this.handlers.get(type)?.delete(fn);
  }

  /** @param {string} type @param {any} [payload] */
  emit(type, payload) {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const fn of [...set]) fn(payload);
  }
}
