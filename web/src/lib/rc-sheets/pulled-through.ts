import { faceLayout, groupsArea } from './bars';
import type { BarGroup } from './types';

interface Web { b: number; h: number; cover: number; stirrupDia: number }
type Face = readonly BarGroup[];

const centroid = (g: Face, sec: Web) => faceLayout(g, sec.b, sec.cover, sec.stirrupDia).centroidFromFace;

/**
 * What the face bending relieves asks of its bars where tension pulls through the whole section, as
 * a share of what they give: the lever rule about the other face's bars. `n`, kN, compression
 * positive; `m`, kN·m, its size; `stress`, MPa, the design stress of the steel.
 */
export function relievedFaceRatio(n: number, m: number, sec: Web, pulled: Face, relieved: Face, stress: number, from = (g: Face) => centroid(g, sec)): number {
  if (!(-n * sec.h / 2 > m)) return 0;
  const a = from(pulled), force = -n * (sec.h / 2 - a) - m;
  if (force <= 1e-9) return 0;
  const held = groupsArea(relieved) * stress / 10 * (sec.h - a - from(relieved));
  return held > 0 ? force / held : Infinity;
}

/** `relievedFaceRatio` of each face, the worst of several sections; without moment both faces are read. */
export function relievedFaces(sections: ReadonlyArray<{ m: number; n: number; bars: { top: Face; bottom: Face } }>, sec: Web, stress: number): { bottom: number; top: number } {
  const known = new Map<Face, number>(), worst = { bottom: 0, top: 0 };
  const from = (g: Face) => {
    if (!known.has(g)) known.set(g, centroid(g, sec));
    return known.get(g)!;
  };
  for (const { m, n, bars } of sections) {
    if (!(n < 0)) continue;
    if (m > -1e-9) worst.top = Math.max(worst.top, relievedFaceRatio(n, Math.abs(m), sec, bars.bottom, bars.top, stress, from));
    if (m < 1e-9) worst.bottom = Math.max(worst.bottom, relievedFaceRatio(n, Math.abs(m), sec, bars.top, bars.bottom, stress, from));
  }
  return worst;
}

/**
 * Where bending changes sign between the sections of a combination in tension, m, and the axial
 * force there, kN, compression positive: bending relieves neither face at those points. `at` reads
 * the combination anywhere along the span.
 */
export function unbentPoints(sections: ReadonlyArray<{ x: number; m: number; n: number }>, at: (x: number) => { m: number; n: number }): Array<{ x: number; n: number }> {
  const by = new Map<number, { low: number; high: number; n: number }>();
  for (const { x, m, n } of sections) {
    const known = by.get(x);
    by.set(x, known ? { low: Math.min(known.low, m), high: Math.max(known.high, m), n: Math.min(known.n, n) } : { low: m, high: m, n });
  }
  const along = [...by].sort((p, q) => p[0] - q[0]), out: Array<{ x: number; n: number }> = [];
  for (let i = 1; i < along.length; i++) {
    const [xa, a] = along[i - 1]!, [xb, b] = along[i]!;
    if (!(Math.min(a.n, b.n) < -1e-6) || !((a.low < 0 && b.high > 0) || (a.high > 0 && b.low < 0)) || xb - xa < 1e-6) continue;
    let from = xa + 1e-4 * (xb - xa), to = xb - 1e-4 * (xb - xa), mFrom = at(from).m, mTo = at(to).m;
    if (!(mFrom * mTo < 0)) continue;
    let x = from, here = at(x);
    for (let round = 0; round < 6 && Math.abs(here.m) > 1e-6; round++) {
      x = from - mFrom * (to - from) / (mTo - mFrom);
      here = at(x);
      if (here.m * mFrom > 0) { from = x; mFrom = here.m; } else { to = x; mTo = here.m; }
    }
    if (here.n < -1e-6) out.push({ x, n: here.n });
  }
  return out;
}
