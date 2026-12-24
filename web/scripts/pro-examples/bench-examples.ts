/**
 * Verification examples solved by the app's own path and held to a closed-form answer in their test.
 */
import { ALL_PROFILES, profileToSectionFull } from '../../src/lib/data/steel-profiles';
import { Model, STEEL } from './model';

/** A pinned column 6 m tall with a sine bow of L/1000, under half its Euler load: P-Delta takes the bow to e0 / (1 − P/Pcr). */
export const EULER = { length: 6, profile: 'CHS 168.3x7.1', bow: 6 / 1000, ratio: 0.5, segments: 20 };

export function eulerPcr(): number {
  const s = profileToSectionFull(ALL_PROFILES.find((p) => p.name === EULER.profile)!);
  return (Math.PI ** 2 * STEEL.e * 1000 * s.iy) / EULER.length ** 2;
}

export function eulerColumn(): Model {
  const m = new Model('Columna de Euler con imperfección', [
    `A pinned ${EULER.length} m steel column, ${EULER.profile}, bowed L/1000 as a half sine and loaded to half its Euler load.`,
    'P-Delta takes its middle out to e0 / (1 - P/Pcr), twice the bow; a linear analysis leaves it at the bow.',
  ]);
  const steel = m.material('Acero F-24', STEEL), sec = m.profile(EULER.profile);
  const L = EULER.length, n = EULER.segments;
  const at = (k: number) => m.node(EULER.bow * Math.sin((Math.PI * k) / n), 0, (L * k) / n);
  for (let k = 1; k <= n; k++) m.member(at(k - 1), at(k), sec, steel);
  m.restrain(at(0), { tx: true, ty: true, tz: true, rz: true });
  m.restrain(at(n), { tx: true, ty: true });
  const P = m.case('D', 'Carga axial');
  m.nodal(at(n), P, { fz: -EULER.ratio * eulerPcr() });
  m.combination('P', [[P, 1]]);
  m.setting('analysis', { selfWeight: [], perCombination: 'pdelta' });
  return m;
}

export const BENCH_EXAMPLES: Record<string, () => string> = {
  'pro-euler-column': () => eulerColumn().text(),
};
