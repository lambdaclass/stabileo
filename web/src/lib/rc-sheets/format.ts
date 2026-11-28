export type Fmt = (v: number, digits?: number) => string;

export function makeFmt(decimal: ',' | '.'): Fmt {
  return (v, digits = 2) => {
    if (!Number.isFinite(v)) return '∞';
    const s = v.toFixed(digits);
    return decimal === ',' ? s.replace('.', ',') : s;
  };
}

export const decimalFor = (locale: string): ',' | '.' => (['en', 'zh', 'ja', 'ko', 'hi'].includes(locale) ? '.' : ',');

export function centimetres(metres: number, decimal: ',' | '.' | Fmt = '.'): string {
  const cm = Math.round(metres * 1000) / 10;
  return typeof decimal === 'function' ? decimal(cm, Number.isInteger(cm) ? 0 : 1) : String(cm).replace('.', decimal);
}
