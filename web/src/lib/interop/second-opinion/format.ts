/** A result value for the tables: five significant figures, very small or very large ones in powers of ten, rounding noise as 0. */
export function formatValue(v: number, locale: string): string {
  if (!Number.isFinite(v)) return '–';
  const a = Math.abs(v);
  if (a < 1e-12) return '0';
  if (a < 1e-3 || a >= 1e7) return v.toExponential(4).replace('.', (0.5).toLocaleString(locale).charAt(1));
  return new Intl.NumberFormat(locale, { maximumSignificantDigits: 5 }).format(v);
}
