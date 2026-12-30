import type { AiProviderAlert, AiProviderCard, AiProviderStatus } from '../lib/api/admin';
import { formatBalance } from '../lib/ai/balance-format';
import { i18n } from '../lib/i18n';
import { fillCopy } from './autoresearch-copy';
import { limitCopy } from './limit-copy';
import type { ProviderCopy } from './provider-copy';

export const usd = (micros: unknown): string => (typeof micros === 'number' ? formatBalance(micros, 'en') : '—');

/** Rounded down, so 99.96 % used never reads as used up before it is. */
export const percent = (value: number): string => (Math.floor(value * 10) / 10).toLocaleString(i18n.locale, { maximumFractionDigits: 1 });

export function day(iso: unknown, withTime = false): string {
  if (typeof iso !== 'string') return '—';
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '—';
  return new Intl.DateTimeFormat(i18n.locale, withTime ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', year: 'numeric' }).format(at);
}

export function duration(copy: ProviderCopy, hours: number): string {
  return hours < 48 ? fillCopy(copy.hours, { n: Math.max(1, Math.round(hours)) }) : fillCopy(copy.days, { n: Math.round(hours / 24) });
}

export function outlookText(copy: ProviderCopy, card: AiProviderCard): string {
  const { limit, outlook } = card;
  if (limit && limit.remaining_micros <= 0) return copy.outlookOut;
  if (outlook.rate_micros === null) return copy.outlookNoData;
  if (outlook.rate_micros === 0) return copy.outlookNoSpend;
  if (outlook.hours_left === null) return '';
  const time = duration(copy, outlook.hours_left);
  if (outlook.before_reset === true) return fillCopy(copy.outlookBefore, { time });
  if (outlook.before_reset === false) return copy.outlookAfter;
  return fillCopy(copy.outlookIn, { time });
}

export function alertText(copy: ProviderCopy, alert: Pick<AiProviderAlert, 'kind' | 'level' | 'details'>): string {
  const d = alert.details;
  if (alert.kind === 'usage' && alert.level === 100) return fillCopy(copy.sentenceUsageOut, { limit: usd(d.limit_micros) });
  if (alert.kind === 'stale' && alert.level === 1) return copy.sentenceStaleLong;
  if (alert.kind === 'balance') {
    if (d.declared) return alert.level === 2 ? copy.sentenceBalanceDeclaredOut : copy.sentenceBalanceDeclaredLow;
    if (alert.level === 2) return copy.sentenceBalanceOut;
  }
  return fillCopy(copy.sentence[alert.kind], {
    percent: typeof d.used_percent === 'number' ? percent(d.used_percent) : '—',
    limit: usd(d.limit_micros),
    left: usd(d.remaining_micros),
    reserve: usd(d.reserve_micros),
    time: typeof d.hours_left === 'number' ? duration(copy, d.hours_left) : '—',
    balance: usd(d.balance_micros),
    n: typeof d.requests === 'number' ? d.requests : '—',
    category: copy.categories[String(d.category)] ?? copy.categories.provider_error,
    last: usd(d.last_hour_micros),
    usual: usd(d.usual_hour_micros),
    date: day(d.expires_at),
    reason: limitCopy(i18n.locale).reasons[String(d.reason)] ?? '—',
  });
}

/** The last 30 UTC days up to the reading, with zeros where there was none. */
export function dailySpend(card: AiProviderCard, now: string): { date: string; micros: number }[] {
  const known = new Map(card.days.map((d) => [d.date, d.micros]));
  const end = Date.parse(`${now.slice(0, 10)}T00:00:00Z`);
  return Array.from({ length: 30 }, (_, i) => {
    const date = new Date(end - (29 - i) * 86_400_000).toISOString().slice(0, 10);
    return { date, micros: known.get(date) ?? 0 };
  });
}

/** Where on the meter the reserve starts: what is used past this point eats into it. */
export function reserveMark(card: AiProviderCard): number | null {
  if (!card.limit || card.limit.limit_micros <= 0) return null;
  return Math.max(0, Math.min(100, 100 - (card.outlook.reserve_micros * 100) / card.limit.limit_micros));
}

export function meterTone(card: AiProviderCard, levels: number[]): 'ok' | 'warn' | 'bad' {
  const { limit, outlook } = card;
  if (!limit) return 'ok';
  if (limit.remaining_micros <= outlook.reserve_micros || limit.used_percent >= levels[2]!) return 'bad';
  return limit.used_percent >= levels[0]! ? 'warn' : 'ok';
}

export const coverageMet = (status: AiProviderStatus): number => status.coverage.filter((c) => c.met).length;
