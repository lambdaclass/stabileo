import { publicI18n } from '../../../../lib/i18n/store.svelte';

const formats = new Map<string, Intl.NumberFormat>();
function format(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${publicI18n.locale}${JSON.stringify(options)}`;
  let f = formats.get(key);
  if (!f) formats.set(key, f = new Intl.NumberFormat(publicI18n.locale, options));
  return f;
}

/** Zero for what is rounding noise beside `scale`, so a bar without force never reads as in tension. */
export const clean = (v: number, scale: number) => (Math.abs(v) <= 1e-9 * Math.abs(scale) ? 0 : v);

/** At most `places` decimals, and never "-0". */
export function fixed(v: number, places = 1): string {
  const text = format({ maximumFractionDigits: places }).format(v);
  return text === format({ maximumFractionDigits: places }).format(-0) ? format({ maximumFractionDigits: places }).format(0) : text;
}

/** Three significant figures for small values and no decimals from a hundred up. */
export function quantity(v: number): string {
  const size = Math.abs(v);
  return fixed(v, size >= 100 ? 0 : size >= 10 ? 1 : 2);
}

export const percent = (ratio: number) => format({ style: 'percent', maximumFractionDigits: 0 }).format(ratio);
export const metres = (v: number) => `${fixed(v, 2)} m`;
export const millimetres = (v: number) => { const mm = v * 1000; return `${fixed(mm, Math.abs(mm) >= 10 ? 0 : 1)} mm`; };
export const force = (v: number) => `${quantity(v)} kN`;
export const moment = (v: number) => `${quantity(v)} kN·m`;
export const mass = (v: number) => `${quantity(v)} kg`;

/** A number typed with a comma or a point; null when it is not one. */
export function parseNumber(text: string): number | null {
  const v = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(v) ? v : null;
}
