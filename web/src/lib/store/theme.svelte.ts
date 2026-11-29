export type ThemePref = 'dark' | 'light' | 'system';
export type Theme = 'dark' | 'light';

export const THEME_KEY = 'stabileo-theme';

function stored(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'system' ? v : 'dark';
  } catch { return 'dark'; }
}

const query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;

let pref = $state<ThemePref>(stored());
let systemLight = $state(query?.matches ?? false);
query?.addEventListener?.('change', (e) => { systemLight = e.matches; });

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
  /** Canvas and WebGL colours are read once; they redraw through this when the theme changes. */
  onChange(fn: (t: Theme) => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  notify(): void {
    for (const fn of listeners) fn(this.current);
  },
};

/** The editor's root carries the theme; public pages, without it, keep their own look. */
export function applyTheme(t: Theme, root: HTMLElement = document.documentElement): void {
  root.dataset.theme = t;
}

export function clearTheme(root: HTMLElement = document.documentElement): void {
  delete root.dataset.theme;
}
