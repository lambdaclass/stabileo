import { formatMoney, formatCredits } from '../../lib/billing/format';

export const money = (byCurrency: Record<string, number> | null | undefined): string => {
  const entries = Object.entries(byCurrency ?? {});
  return entries.length ? entries.map(([currency, minor]) => formatMoney(minor, currency, 'en')).join(' · ') : '—';
};

export const one = (minor: number | null | undefined, currency: string | null | undefined): string =>
  minor === null || minor === undefined || !currency ? '—' : formatMoney(minor, currency, 'en');

export const credits = (micros: number | null | undefined): string => (micros === null || micros === undefined ? '—' : formatCredits(micros, 'en'));

export const usd = (micros: number | null | undefined): string =>
  micros === null || micros === undefined ? '—' : new Intl.NumberFormat('en', { style: 'currency', currency: 'USD', maximumFractionDigits: micros < 1_000_000 ? 4 : 2 }).format(micros / 1_000_000);

export const pct = (ratio: number | null | undefined): string => (ratio === null || ratio === undefined ? '—' : `${(ratio * 100).toFixed(1)} %`);

export const date = (iso: string | null | undefined): string => (iso ? new Date(iso).toISOString().replace('T', ' ').slice(0, 16) : '—');
