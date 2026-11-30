export type ThemePref = 'dark' | 'light' | 'system';
export type Theme = 'dark' | 'light';
export type ThemeSurface = 'editor' | 'public';

export const THEME_KEY = 'stabileo-theme';

export function parsePref(v: string | null): ThemePref {
  return v === 'light' || v === 'dark' ? v : 'system';
}

function stored(): ThemePref {
  try { return parsePref(localStorage.getItem(THEME_KEY)); } catch { return 'system'; }
}

const query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;

let pref = $state<ThemePref>(stored());
let systemLight = $state(query?.matches ?? false);
query?.addEventListener?.('change', (e) => { systemLight = e.matches; });
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => { if (e.key === THEME_KEY) pref = parsePref(e.newValue); });
}

const listeners = new Set<(t: Theme) => void>();

export function resolveTheme(p: ThemePref, prefersLight: boolean): Theme {
  if (p === 'system') return prefersLight ? 'light' : 'dark';
  return p;
}

export const theme = {
  get pref(): ThemePref { return pref; },
  set pref(v: ThemePref) {
    pref = v;
    try { localStorage.setItem(THEME_KEY, v); } catch { /* private window */ }
  },
  get current(): Theme { return resolveTheme(pref, systemLight); },
  get light(): boolean { return this.current === 'light'; },
  toggle(): void { this.pref = this.light ? 'dark' : 'light'; },
  /** Canvas and WebGL colours are read once; they redraw through this when the theme changes. */
  onChange(fn: (t: Theme) => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  notify(): void {
    for (const fn of listeners) fn(this.current);
  },
};

const THEME_COLOR: Record<ThemeSurface, Record<Theme, string>> = {
  editor: { dark: '#23272f', light: '#f4f7fa' },
  public: { dark: '#0c1620', light: '#f4f7fa' },
};

/**
 * Dark public pages carry no attribute: `[data-theme='dark']` is the editor's slate, and the
 * site's dark is the ink palette `:root` already holds. Must match the boot script in index.html.
 */
export function applyTheme(t: Theme, surface: ThemeSurface = 'editor', root: HTMLElement = document.documentElement): void {
  if (surface === 'editor' || t === 'light') root.dataset.theme = t;
  else delete root.dataset.theme;
  root.ownerDocument.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[surface][t]);
}
