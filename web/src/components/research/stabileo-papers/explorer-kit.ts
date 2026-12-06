import type { PaperLocale } from './types';

export type Point = readonly [number, number];
export type Scale = (value: number) => number;
export type Box = { left: number; right: number; top: number; bottom: number };

export function scale(d0: number, d1: number, r0: number, r1: number): Scale {
  return (value) => r0 + ((value - d0) / (d1 - d0)) * (r1 - r0);
}

export function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

export function sample(f: (x: number) => number, a: number, b: number, n = 120): Point[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const x = a + ((b - a) * i) / n;
    return [x, f(x)] as const;
  });
}

export function path(points: readonly Point[], x: Scale, y: Scale): string {
  return points.map(([u, v], i) => `${i ? 'L' : 'M'}${x(u).toFixed(1)} ${y(v).toFixed(1)}`).join('');
}

export function interpolate(table: readonly Point[], x: number): number {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [x1, y1] = table[i];
    if (x <= x1) {
      const [x0, y0] = table[i - 1];
      return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return table[table.length - 1][1];
}

export function ticks(a: number, b: number, step: number): number[] {
  const out: number[] = [];
  for (let v = Math.ceil(a / step - 1e-9) * step; v <= b + 1e-9; v += step) out.push(Number(v.toFixed(10)));
  return out;
}

const formats = new Map<string, Intl.NumberFormat>();

export function fmt(locale: PaperLocale, value: number, digits = 2): string {
  const key = `${locale}:${digits}`;
  if (!formats.has(key)) formats.set(key, new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: true }));
  return formats.get(key)!.format(value).replace('-', '−');
}

export function percent(locale: PaperLocale, value: number, digits = 1): string {
  return `${fmt(locale, value, digits)}%`;
}
