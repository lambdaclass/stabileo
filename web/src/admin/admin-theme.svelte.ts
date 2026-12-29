export type AdminThemePref = 'system' | 'light' | 'dark';
export type AdminResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'stabileo-admin-theme';

function readPref(): AdminThemePref {
  if (typeof localStorage === 'undefined') return 'system';
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === 'light' || raw === 'dark' ? raw : 'system';
  } catch {
    return 'system';
  }
}

function systemTheme(): AdminResolvedTheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function apply(pref: AdminThemePref): void {
  if (typeof document === 'undefined') return;
  if (pref === 'system') {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.setAttribute('data-theme', pref);
  }
}

const initialPref = readPref();
let pref = $state<AdminThemePref>(initialPref);
let sys = $state<AdminResolvedTheme>(systemTheme());

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  apply(initialPref);
  const mq = window.matchMedia('(prefers-color-scheme: light)');
  const onChange = (e: MediaQueryListEvent) => {
    sys = e.matches ? 'light' : 'dark';
  };
  mq.addEventListener?.('change', onChange);
}

export const adminTheme = {
  get pref(): AdminThemePref { return pref; },
  get current(): AdminResolvedTheme { return pref === 'system' ? sys : pref; },

  set(next: AdminThemePref): void {
    pref = next;
    apply(next);
    if (typeof localStorage !== 'undefined') {
      try {
        if (next === 'system') localStorage.removeItem(STORAGE_KEY);
        else localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore private browsing quota errors.
      }
    }
  },

  toggle(): void {
    this.set(this.current === 'dark' ? 'light' : 'dark');
  },
};
