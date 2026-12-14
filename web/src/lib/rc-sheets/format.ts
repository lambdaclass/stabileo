export type Fmt = (v: number, digits?: number) => string;

export function makeFmt(decimal: ',' | '.'): Fmt {
  return (v, digits = 2) => {
    if (!Number.isFinite(v)) return '∞';
    const s = v.toFixed(digits);
    return decimal === ',' ? s.replace('.', ',') : s;
  };
}

export const decimalFor = (locale: string): ',' | '.' => (['en', 'zh', 'ja', 'ko', 'hi'].includes(locale) ? '.' : ',');

export function scaleMetres(value: number, power: 2 | 3): number {
  if (!Number.isFinite(value)) return value;
  const [mantissa, exponent] = String(value).split('e');
  return Number(mantissa + 'e' + (Number(exponent ?? 0) + power));
}

export function centimetres(metres: number, decimal: ',' | '.' | Fmt = '.'): string {
  const cm = Number(scaleMetres(metres, 2).toPrecision(12));
  const text = String(cm);
  if (typeof decimal !== 'function') return text.replace('.', decimal);
  const [mantissa, exponent] = text.split('e');
  const digits = Math.max(0, (mantissa!.split('.')[1]?.length ?? 0) - Number(exponent ?? 0));
  return digits <= 100 ? decimal(cm, digits) : text.replace('.', decimal(1.5, 1).includes(',') ? ',' : '.');
}
