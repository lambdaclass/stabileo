import { barsAtX, type BeamComboForces, type BeamDemand } from './beam-row';
import { keptByPosition } from './cage-reading';
import { ratioOf, type BarGroup, type BeamAdopted } from './types';

type Bars = { top: BarGroup[]; bottom: BarGroup[] };
type Strength = (bars: Bars, sagging: boolean, n: number) => number;

const labelOf = (bars: Bars) => [bars.top, bars.bottom].map((face) => face.map((g) => `${g.count}x${g.dia}`).join('+')).join('/');

/**
 * The worst bending of each face over the stations of a combination with the bars `a` has at each,
 * every moment with the axial force that acts with it, as a share of `strength`, kN·m. A span
 * without axial force reads 0: the envelope of its largest moments covers every station.
 */
export function bendingAlong(d: BeamDemand, a: BeamAdopted, strength: Strength): (k: BeamComboForces) => { bottom: number; top: number } {
  if (!d.combos.some((k) => k.stations?.some((p) => Math.abs(p.n) > 1e-6))) return () => ({ bottom: 0, top: 0 });
  const at = keptByPosition((x) => { const bars = barsAtX(d, a, x); return { bars, label: labelOf(bars) }; });
  const known = new Map<string, number>();
  const carried = (x: number, sagging: boolean, n: number) => {
    const { bars, label } = at(x), key = `${label}|${sagging}|${n}`;
    let m = known.get(key);
    if (m === undefined) { m = strength(bars, sagging, n); known.set(key, m); }
    return m;
  };
  return (k) => {
    const worst = { bottom: 0, top: 0 };
    for (const p of k.stations ?? []) {
      if (p.m > 1e-6) worst.bottom = Math.max(worst.bottom, ratioOf(p.m, carried(p.x, true, p.n)));
      if (p.m < -1e-6) worst.top = Math.max(worst.top, ratioOf(-p.m, carried(p.x, false, p.n)));
    }
    return worst;
  };
}
