import { TOKEN_MICROS } from '../ai/balance-format';

const ZERO_DECIMAL = new Set(['CLP', 'JPY', 'KRW']);

/** An amount in the currency's minor unit, as the person's locale writes it. */
export function formatMoney(minor: number, currency: string, locale: string): string {
  const units = ZERO_DECIMAL.has(currency) ? minor : minor / 100;
  return new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: ZERO_DECIMAL.has(currency) ? 0 : 2 }).format(units);
}

/** Whole credits in credit micros (one credit is one token of Stabileo AI balance). */
export const CREDIT_MICROS = TOKEN_MICROS;

/**
 * Credits as the person reads them: a balance rounded down so it never shows more than there is, a
 * tenth below ten.
 */
export function creditAmount(micros: number): number {
  const credits = micros / CREDIT_MICROS;
  const step = Math.abs(credits) < 10 ? 10 : 1;
  return Math.floor(Math.round(credits * step * 1e6) / 1e6) / step;
}

export function formatCredits(micros: number, locale: string): string {
  return creditAmount(micros).toLocaleString(locale, { maximumFractionDigits: 1 });
}

export function formatDate(iso: string | null | undefined, locale: string): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
}
