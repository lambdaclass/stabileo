const KEY = 'stabileo-axial-swapped';

function stored(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

let swapped = $state(stored());

/**
 * Which colour each sign of axial force is drawn in. Tension red and compression blue by default;
 * swapped, the other way round, as several programs and textbooks draw them. A reader's
 * preference, kept in this browser.
 */
export const axialColors = {
  get swapped(): boolean { return swapped; },
  set swapped(v: boolean) {
    swapped = v;
    try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* private mode */ }
  },
};

/** The tension and compression colours as drawn, given the default pair. */
export function axialPair<T>(tension: T, compression: T): { tension: T; compression: T } {
  return swapped ? { tension: compression, compression: tension } : { tension, compression };
}
