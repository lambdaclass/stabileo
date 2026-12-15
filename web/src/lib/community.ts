import { API_URL } from './api/client';

export interface CommunityCountry { country: string; count: number }
export interface CommunityCity { country: string; city: string | null; lat: number; lon: number; count: number }
export interface CommunityGrowthPoint { date: string; total: number }
export interface Community {
  accounts: number;
  located: number;
  geo: 'off' | 'loading' | 'ready';
  countries: CommunityCountry[];
  cities: CommunityCity[];
  growth: CommunityGrowthPoint[];
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidIsoDate(s: string): boolean {
  const m = ISO_DATE.exec(s);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function parseCommunity(raw: unknown): Community | null {
  if (!isRecord(raw) || !isRecord(raw.data)) return null;
  const d = raw.data;
  if (!isNumber(d.accounts) || !Array.isArray(d.countries) || !Array.isArray(d.cities)) return null;
  const countries = d.countries.filter((c): c is CommunityCountry => isRecord(c) && typeof c.country === 'string' && isNumber(c.count));
  const cities = d.cities.filter((c): c is CommunityCity => isRecord(c) && typeof c.country === 'string' && isNumber(c.lat) && isNumber(c.lon) && isNumber(c.count));
  const growth: CommunityGrowthPoint[] = [];
  if (Array.isArray(d.growth)) {
    let lastDate = '';
    let lastTotal = 0;
    for (const g of d.growth) {
      if (
        isRecord(g) &&
        typeof g.date === 'string' &&
        isValidIsoDate(g.date) &&
        typeof g.total === 'number' &&
        Number.isSafeInteger(g.total) &&
        g.total >= lastTotal &&
        g.date > lastDate
      ) {
        growth.push({ date: g.date, total: g.total });
        lastDate = g.date;
        lastTotal = g.total;
      }
    }
  }
  return {
    accounts: d.accounts,
    located: isNumber(d.located) ? d.located : 0,
    geo: d.geo === 'ready' || d.geo === 'loading' ? d.geo : 'off',
    countries,
    cities,
    growth,
  };
}

export type GrowthRange = 'all' | '90d' | '30d';

export interface GrowthSlice {
  points: CommunityGrowthPoint[];
  /** Number of users added in the recent window (30d if span >= 30d, else 7d, else total span). */
  recentAdded: number;
  recentWindow: '30d' | '7d' | 'all';
  spanDays: number;
  /** Daily delta aligned with `points[i]` (compared to the previous known point, or 0 for the very first point). */
  deltas: number[];
}

function daysBetween(startIso: string, endIso: string): number {
  const a = Date.parse(`${startIso}T00:00:00Z`);
  const b = Date.parse(`${endIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 0;
  return Math.round((b - a) / 86_400_000);
}

export function sliceGrowth(allPoints: readonly CommunityGrowthPoint[], range: GrowthRange): GrowthSlice {
  if (allPoints.length === 0) {
    return { points: [], recentAdded: 0, recentWindow: 'all', spanDays: 0, deltas: [] };
  }
  const first = allPoints[0]!;
  const last = allPoints[allPoints.length - 1]!;
  const spanDays = daysBetween(first.date, last.date);
  const lastMs = Date.parse(`${last.date}T00:00:00Z`);

  const countSinceDays = (days: number): number => {
    const cutoffMs = lastMs - days * 86_400_000;
    let baseline = 0;
    for (const pt of allPoints) {
      if (Date.parse(`${pt.date}T00:00:00Z`) <= cutoffMs) baseline = pt.total;
      else break;
    }
    return Math.max(0, last.total - baseline);
  };

  const recentWindow: '30d' | '7d' | 'all' = spanDays >= 30 ? '30d' : spanDays >= 7 ? '7d' : 'all';
  const recentAdded =
    recentWindow === '30d'
      ? countSinceDays(30)
      : recentWindow === '7d'
        ? countSinceDays(7)
        : Math.max(0, last.total - first.total);

  let startIdx = 0;
  if (range !== 'all') {
    const days = range === '30d' ? 30 : 90;
    const cutoffMs = lastMs - days * 86_400_000;
    startIdx = allPoints.findIndex((pt) => Date.parse(`${pt.date}T00:00:00Z`) >= cutoffMs);
    if (startIdx < 0) startIdx = 0;
    // Keep at least two points when available so range toggles on sparse histories never collapse the chart.
    if (allPoints.length >= 2) {
      startIdx = Math.min(startIdx, allPoints.length - 2);
    }
  }

  const points = allPoints.slice(startIdx);
  const deltas = points.map((pt, idx) => {
    const prev = idx > 0 ? points[idx - 1]! : startIdx > 0 ? allPoints[startIdx - 1]! : null;
    return prev ? Math.max(0, pt.total - prev.total) : 0;
  });

  return { points, recentAdded, recentWindow, spanDays, deltas };
}

/** The day sign-up opened to everyone: the public chart starts there. */
export const SIGNUP_OPENED = '2026-11-20';

/**
 * `sliceGrowth` drawn from `SIGNUP_OPENED`: the accounts made before it are the first point's total,
 * each point's delta and the recent count still read the whole series, and the span is the one since
 * the opening whatever the range. A series with nothing on or after the opening is drawn whole.
 */
export function sliceFromOpening(all: readonly CommunityGrowthPoint[], range: GrowthRange): GrowthSlice {
  const whole = sliceGrowth(all, range);
  const at = all.findIndex((p) => p.date >= SIGNUP_OPENED);
  if (at <= 0) return whole;
  const opened = all[at]!.date === SIGNUP_OPENED ? all.slice(at) : [{ date: SIGNUP_OPENED, total: all[at - 1]!.total }, ...all.slice(at)];
  const drawn = sliceGrowth(opened, range);
  const previous = new Map(all.map((p, i) => [p.date, i > 0 ? all[i - 1]!.total : p.total]));
  const deltas = drawn.points.map((p) => Math.max(0, p.total - (previous.get(p.date) ?? p.total)));
  return { ...whole, points: drawn.points, deltas, spanDays: drawn.spanDays };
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
