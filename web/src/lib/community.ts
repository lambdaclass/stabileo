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

let pending: Promise<Community | null> | null = null;

/** Null when the backend cannot be reached, and always while the site is being prerendered. */
export function loadCommunity(): Promise<Community | null> {
  if (typeof window === 'undefined' || (window as { __prerenderCapture?: boolean }).__prerenderCapture) return Promise.resolve(null);
  pending ??= fetch(`${API_URL}/api/v1/community`, { headers: { accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : null))
    .then(parseCommunity)
    .catch(() => null)
    .then((value) => {
      if (!value) pending = null;
      return value;
    });
  return pending;
}

export function countryLabel(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}
