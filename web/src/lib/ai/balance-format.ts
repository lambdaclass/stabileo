import { tp } from '../i18n';

export function formatBalance(micros: number, locale: string): string {
  const dollars = micros / 1_000_000;
  const digits = Math.abs(dollars) < 1 && dollars !== 0 ? 4 : 2;
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: digits }).format(dollars);
}

/** One token of Stabileo AI balance: a cent paid, in micro-dollars (`StabileoAi.Pricing`). */
export const TOKEN_MICROS = 10_000;

/**
 * Tokens as the person reads them: a balance rounded down, so it never shows more than there is;
 * a charge rounded up, so a request that cost something never reads 0. A tenth below 10 tokens.
 */
export function tokenAmount(micros: number, kind: 'balance' | 'charge' = 'balance'): number {
  const tokens = micros / TOKEN_MICROS;
  const step = Math.abs(tokens) < 10 ? 10 : 1;
  const round = kind === 'charge' ? Math.ceil : Math.floor;
  return round(Math.round(tokens * step * 1e6) / 1e6) / step;
}

export function formatTokens(micros: number, locale: string, kind: 'balance' | 'charge' = 'balance'): string {
  const n = tokenAmount(micros, kind);
  return tp(n === 1 ? 'ai.tokens.one' : 'ai.tokens.other', { n: n.toLocaleString(locale, { maximumFractionDigits: 1 }) });
}
