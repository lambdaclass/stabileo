import type { SteelProfile } from './steel-profiles';

/** Ties («tensores»): hot-rolled round bars, EN 10060, every property from the diameter. */
const bar = (d: number): SteelProfile => {
  const r = d / 20; // cm
  const a = Math.PI * r * r;
  const i = (Math.PI * r ** 4) / 4;
  return {
    family: 'RD', name: `RD ${d}`, h: d, b: d, t: d / 2,
    a: +a.toFixed(3), iy: +i.toFixed(4), iz: +i.toFixed(4), j: +(2 * i).toFixed(4),
    weight: +(a * 0.785).toFixed(3),
  };
};

export const ROUND_BARS: SteelProfile[] = [10, 12, 16, 20, 25, 32].map(bar);
