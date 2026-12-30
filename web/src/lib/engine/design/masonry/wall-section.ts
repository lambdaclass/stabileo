/** In-plane bending with axial load of a masonry wall whose bars stand along its length, by strain compatibility with a rectangular stress block. */

/** A bar, or bars together: its distance from the compressed end, m, and area, mm². */
export interface WallBar { x: number; area: number }
export interface WallSection {
  L: number;
  /** Width that takes compression, m. */
  b: number;
  bars: readonly WallBar[];
  /** Yield or design strength of the steel, MPa. */
  fy: number;
  /** Stress of the block, MPa, its depth over the neutral axis', and the strain at the compressed end. */
  stress: number; depth: number; strain: number;
}
export interface SectionStrength {
  /** About the middle of the wall, kN·m. */
  M: number;
  /** Neutral axis from the compressed end, m. */
  c: number;
  /** Strain of the farthest bar, tension positive. */
  tension: number;
}

const ES = 200000;
export const barArea = (d: number) => (Math.PI * d * d) / 4;

/** The moment a wall holds under N (kN, compression positive); bars in compression do not count. Null where no neutral axis balances N. */
export function wallMoment(s: WallSection, N: number): SectionStrength | null {
  const far = Math.max(0, ...s.bars.map((b) => b.x)), sum = s.bars.reduce((a, b) => a + b.area, 0);
  if (N <= (-sum * s.fy) / 1000 || N >= s.stress * 1000 * s.b * s.L) return null;
  const at = (c: number) => {
    const a = Math.min(s.depth * c, s.L), C = s.stress * 1000 * s.b * a;
    let n = C, M = C * (s.L / 2 - a / 2);
    for (const bar of s.bars) {
      if (bar.x <= c) continue;
      const T = (bar.area * Math.min(s.fy, (ES * s.strain * (bar.x - c)) / c)) / 1000;
      n -= T; M += T * (bar.x - s.L / 2);
    }
    return { n, M };
  };
  let lo = 1e-9, hi = s.L / s.depth;
  for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (at(mid).n > N) hi = mid; else lo = mid; }
  const c = (lo + hi) / 2;
  return { M: at(c).M, c, tension: (s.strain * (far - c)) / c };
}

/** Bars gathered at each end and one every `s` between them. */
export function barsAlong(L: number, v: { endBars: number; endDia: number; dia: number; s: number }, end = 0.1): WallBar[] {
  const group = v.endBars * barArea(v.endDia), out: WallBar[] = [{ x: end, area: group }, { x: L - end, area: group }];
  const gaps = Math.max(1, Math.ceil((L - 2 * end) / v.s - 1e-6));
  for (let i = 1; i < gaps; i++) out.push({ x: end + (i * (L - 2 * end)) / gaps, area: barArea(v.dia) });
  return out;
}
