import { API_URL } from './api/client';

export interface CommunityCountry { country: string; count: number }
export interface CommunityCity { country: string; city: string | null; lat: number; lon: number; count: number }
export interface Community {
  accounts: number;
  located: number;
  geo: 'off' | 'loading' | 'ready';
  countries: CommunityCountry[];
  cities: CommunityCity[];
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function parseCommunity(raw: unknown): Community | null {
  if (!isRecord(raw) || !isRecord(raw.data)) return null;
  const d = raw.data;
  if (!isNumber(d.accounts) || !Array.isArray(d.countries) || !Array.isArray(d.cities)) return null;
  const countries = d.countries.filter((c): c is CommunityCountry => isRecord(c) && typeof c.country === 'string' && isNumber(c.count));
  const cities = d.cities.filter((c): c is CommunityCity => isRecord(c) && typeof c.country === 'string' && isNumber(c.lat) && isNumber(c.lon) && isNumber(c.count));
  return {
    accounts: d.accounts,
    located: isNumber(d.located) ? d.located : 0,
    geo: d.geo === 'ready' || d.geo === 'loading' ? d.geo : 'off',
    countries,
    cities,
  };
}

const FRESH_MS = 300_000;
const LOADING_MS = 15_000;

let cached: { until: number; promise: Promise<Community | null> } | null = null;

/** Null when the backend cannot be reached, and always while the site is being prerendered. Kept as long as the backend lets a browser keep it. */
export function loadCommunity(): Promise<Community | null> {
  if (typeof window === 'undefined' || (window as { __prerenderCapture?: boolean }).__prerenderCapture) return Promise.resolve(null);
  const now = Date.now();
  if (cached && now < cached.until) return cached.promise;
  const promise = fetch(`${API_URL}/api/v1/community`, { headers: { accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : null))
    .then(parseCommunity)
    .catch(() => null);
  const entry = { until: now + FRESH_MS, promise };
  cached = entry;
  void promise.then((value) => {
    if (cached !== entry) return;
    if (!value) cached = null;
    else if (value.geo === 'loading') entry.until = now + LOADING_MS;
  });
  return promise;
}

export function countryLabel(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}
