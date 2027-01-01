import { beta1 } from '../../engine/codes/argentina/cirsoc201-basis';

const ES = 200000, CRUSH = 0.003;

export interface WallStrength { /** kN·m. */ mn: number; /** The neutral axis, m. */ c: number }

/** Mn of a wall in its plane at Pn, kN, on its bars (m along it from its middle, cm²), with no φ: strain compatibility with the rectangular block. */
export function wallStrength(length: number, thickness: number, bars: ReadonlyArray<{ x: number; area: number }>, { fc, fy }: { fc: number; fy: number }, pn: number): WallStrength {
  const block = beta1(fc), stress = 0.85 * fc;
  const at = (c: number) => {
    const a = Math.min(block * c, length);
    let n = stress * thickness * a * 1000, m = n * (length / 2 - a / 2);
    for (const b of bars) {
      const deep = length / 2 - b.x, s = Math.max(-fy, Math.min(fy, (ES * CRUSH * (c - deep)) / c)), f = (s - (deep < a && s > 0 ? stress : 0)) * b.area * 0.1;
      n += f; m += f * b.x;
    }
    return { n, m };
  };
  let lo = 1e-4, hi = 20 * length;
  if (at(hi).n < pn || at(lo).n > pn) return { mn: 0, c: at(lo).n > pn ? 0 : Infinity };
  for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (at(mid).n < pn) lo = mid; else hi = mid; }
  return { mn: Math.max(0, at(hi).m), c: hi };
}
