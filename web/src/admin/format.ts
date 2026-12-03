import { i18n, t } from '../lib/i18n';
import type { Place } from '../lib/api/admin';

const ADMIN_UTC_OFFSET_MS = -3 * 3_600_000;

/** The day in Buenos Aires, which is how the backend counts admin days. */
export function adminDay(at: number | string = Date.now()): string {
  const ms = typeof at === 'string' ? Date.parse(at) : at;
  return new Date(ms + ADMIN_UTC_OFFSET_MS).toISOString().slice(0, 10);
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return t('admin.never');
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(i18n.locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['week', 604_800],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];

export function formatAgo(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return t('admin.never');
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const seconds = Math.round((then - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(i18n.locale, { numeric: 'auto' });
  for (const [unit, size] of STEPS) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return rtf.format(0, 'minute');
}

export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(i18n.locale, { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function placeLabel(place: Place | null | undefined): string {
  if (!place) return '—';
  const local = [place.city, place.region].filter((p, i, all) => p && all.indexOf(p) === i);
  return [...local, countryName(place.country)].join(', ');
}

export function placeShort(place: Place | null | undefined): string {
  if (!place) return '—';
  return place.city ? `${place.city} · ${place.country}` : countryName(place.country);
}
