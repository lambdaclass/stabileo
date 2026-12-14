export function loadFactorText(v: number, locale: string): string {
  const small = v !== 0 && Math.abs(v) < 1;
  return v.toLocaleString(locale, small
    ? { minimumSignificantDigits: 3, maximumSignificantDigits: 3, useGrouping: false }
    : { minimumFractionDigits: 3, maximumFractionDigits: 3, useGrouping: false });
}
