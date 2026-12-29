import { i18n, t, tp } from '../../lib/i18n';
import { metricLabel } from '../metric-labels';
import type { Money, SpendSync } from '../../lib/api/marketing-admin';

export function count(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return new Intl.NumberFormat(i18n.locale, { maximumFractionDigits: n < 10 && n % 1 !== 0 ? 1 : 0 }).format(n);
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(i18n.locale, { style: 'currency', currency, maximumFractionDigits: amount >= 1000 ? 0 : 2 }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export function decimalAmount(text: string): string {
  return text.trim().replace(',', '.');
}

export function syncWaitMinutes(sync: SpendSync | null, now: number = Date.now()): number | null {
  if (!sync || sync.ok || !sync.rate_limited || !sync.retry_at) return null;
  const left = Date.parse(sync.retry_at) - now;
  return left > 0 ? Math.ceil(left / 60_000) : null;
}

export function money(spend: Money[] | undefined): string {
  if (!spend || spend.length === 0) return '—';
  return spend.map((m) => formatMoney(Number(m.amount), m.currency)).join(' + ');
}

export type CostBasis = 'accounts' | 'activated' | 'analyzed' | 'saved' | 'exported';
export const COST_BASES: CostBasis[] = ['accounts', 'activated', 'analyzed', 'saved', 'exported'];

export function costPer(spend: Money[] | undefined, conversions: number): string {
  if (!spend || spend.length === 0) return '—';
  if (conversions <= 0) return spend.some((m) => Number(m.amount) > 0) ? '∞' : '—';
  return spend.map((m) => formatMoney(Number(m.amount) / conversions, m.currency)).join(' + ');
}

export function percent(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return new Intl.NumberFormat(i18n.locale, { style: 'percent', maximumFractionDigits: n < 0.1 ? 1 : 0 }).format(n);
}

function known(key: string, fallback: string): string {
  const text = t(key);
  return text === key ? fallback : text;
}

const BRANDS: Record<string, string> = { tiktok: 'TikTok', x: 'X' };

export function channelLabel(channel: string): string {
  return known(`admin.ads.channel.${channel}`, BRANDS[channel] ?? channel);
}

/**
 * The campaigns the ad links tag by hand, named as the ad managers name them. X's posts carry
 * `utm_campaign=x-<language>`; the paused English campaign carried `stabileo-en`, which Meta's own
 * links also say, so the key is the channel and the tag together.
 */
const KNOWN_CAMPAIGNS: Record<string, string> = {
  'x:x-en': 'X · EN · pwvhx',
  'x:x-es': 'X · ES · pwvhy',
  'x:x-pt': 'X · PT · pwvhz',
  'x:stabileo-en': 'X · EN · pttvx (paused)',
};

function withoutMetaTags(name: string): string {
  let kept = name;
  while (kept.endsWith(']')) {
    const from = kept.lastIndexOf('[gos:');
    if (from < 0 || kept.indexOf(']', from) !== kept.length - 1) break;
    kept = kept.slice(0, from).trimEnd();
  }
  return kept;
}

/** Meta appends `[gos:…]` to the campaigns its assistant builds; it says nothing to a reader. */
export function campaignLabel(channel: string, campaign: string): string {
  const spaced = campaign.replace(/\s+/g, ' ').trim();
  const named = withoutMetaTags(spaced) || spaced;
  return KNOWN_CAMPAIGNS[`${channel}:${named.toLowerCase()}`] ?? (named || '—');
}

export function countryLabel(code: string): string {
  if (code === 'unknown') return t('admin.ads.channel.unknown');
  try {
    return new Intl.DisplayNames([i18n.locale], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** The share of accounts with no origin at all: typed the address, or nothing was kept. */
export function unattributedShare(channels: { channel: string; accounts: number }[]): number | null {
  const total = channels.reduce((sum, c) => sum + c.accounts, 0);
  if (total === 0) return null;
  return channels.filter((c) => c.channel === 'direct' || c.channel === 'unknown').reduce((sum, c) => sum + c.accounts, 0) / total;
}

export function triggerLabel(trigger: string): string {
  const [where, detail] = trigger.split('.', 2);
  if (where === 'gate' && detail) return tp('admin.ads.trigger.gate', { action: metricLabel('gate_actions', detail) });
  if (where === 'register' && detail) return tp('admin.ads.trigger.register', { place: known(`admin.ads.place.${detail}`, detail) });
  return known(`admin.ads.trigger.${trigger}`, trigger);
}

/** Spend over a count, per currency; `—` where the count is unknown or nothing was spent. */
export function costEach(spend: Money[] | undefined, n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return costPer(spend, n);
}

export function ratio(part: number | null | undefined, whole: number | null | undefined): number | null {
  if (part === null || part === undefined || !whole) return null;
  return part / whole;
}
