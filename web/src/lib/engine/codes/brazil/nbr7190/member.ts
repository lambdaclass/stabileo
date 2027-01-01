/**
 * Timber members by NBR 7190-1:2022: tension, compression, bending about both axes, shear, their
 * combinations and stability, rectangular and round sections. Stresses in MPa, forces in kN, m.
 *
 * The reference values are characteristic ones (Tabelas 2 and 3). Bearing across the grain (6.2),
 * notches and connections are not read here.
 */
import { statusOfRatio, type CheckInput, type CheckRow } from '../../../../design-contract';
import type { TimberDemand, TimberReference, TimberSection } from '../../../design/materials/timber';

export type HumidityClass = 1 | 2 | 3 | 4;
export const NBR7190 = { code: 'nbr-7190', edition: '2022' } as const;

const GAMMA_NORMAL = 1.4, GAMMA_SHEAR = 1.8;
const KMOD2: Readonly<Record<HumidityClass, number>> = { 1: 1, 2: 0.9, 3: 0.8, 4: 0.7 };
const PERMANENT = new Set(['D', 'G', 'SW', 'DEAD', 'H', 'F', 'PT']);
const EARTHQUAKE = new Set(['E', 'EX', 'EY', 'EZ', 'IMPACT']);

export interface LoadShare { type: string; factor: number }

/**
 * kmod1 of Tabela 4 from the leading variable action of the combination, the one with the largest
 * factor: wind is short, earthquake and impact instantaneous, any other variable long. Two leading
 * alike: the longer.
 */
export function kmod1(shares: readonly LoadShare[]): number {
  const variable = shares.filter((s) => s.factor !== 0 && !PERMANENT.has(s.type.toUpperCase()));
  if (!variable.length) return 0.6;
  const top = Math.max(...variable.map((s) => Math.abs(s.factor)));
  return Math.min(...variable.filter((s) => Math.abs(s.factor) >= 0.999 * top).map(({ type }) => {
    const t = type.toUpperCase();
    return EARTHQUAKE.has(t) ? 1.1 : t.startsWith('W') ? 0.9 : 0.7;
  }));
}

/** βM of 6.5.6 (Tabela 8), for h ≥ b. */
export const betaM = (hb: number): number => (4 / Math.PI) * (4 / 1.4) * (hb ** 1.5 / Math.sqrt(hb - 0.63));

/** kc of 6.5.5 and its λrel. */
export function kc(slenderness: number, fc0k: number, e05: number, kind: TimberReference['kind']): { kc: number; rel: number } {
  const rel = (slenderness / Math.PI) * Math.sqrt(fc0k / e05);
  const beta = kind === 'glulam' ? 0.1 : 0.2;
  const k = 0.5 * (1 + beta * (rel - 0.3) + rel * rel);
  return { rel, kc: rel <= 0.3 ? 1 : Math.min(1, 1 / (k + Math.sqrt(k * k - rel * rel))) };
}

interface Props { A: number; S1: number; S2: number; i1: number; i2: number; shear: number; kM: number }

function propsOf(s: TimberSection): Props {
  if (s.round) {
    const D = (2 * s.d) / Math.sqrt(Math.PI);
    const S = (Math.PI * D ** 3) / 32;
    return { A: (Math.PI * D * D) / 4, S1: S, S2: S, i1: D / 4, i2: D / 4, shear: 4 / 3, kM: 1 };
  }
  const { b, d } = s;
  return { A: b * d, S1: (b * d * d) / 6, S2: (d * b * b) / 6, i1: d / Math.sqrt(12), i2: b / Math.sqrt(12), shear: 1.5, kM: 0.7 };
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const inp = (symbol: string, value: number, unit?: string): CheckInput => ({ symbol, value: r3(value), ...(unit ? { unit } : {}) });

export interface Nbr7190Demand extends TimberDemand { shares: readonly LoadShare[] }

/** Every row of one member, each at its worst demand. */
export function nbr7190Rows(
  ref: TimberReference, sec: TimberSection, humidity: HumidityClass,
  geo: { L: number; Lb: number; kStrong?: number; kWeak?: number }, demands: readonly Nbr7190Demand[],
): CheckRow[] {
  const p = propsOf(sec);
  const e05 = ref.emin ?? 0.7 * ref.e;
  const s1 = ((geo.kStrong ?? 1) * geo.L) / p.i1, s2 = ((geo.kWeak ?? 1) * geo.L) / p.i2;
  const c1 = kc(s1, ref.fc, e05, ref.kind), c2 = kc(s2, ref.fc, e05, ref.kind);
  const stocky = c1.rel <= 0.3 && c2.rel <= 0.3;
  const strongIsDeep = !sec.round && sec.d > sec.b;
  const slenderB = strongIsDeep ? geo.Lb / sec.b : 0;
  const bM = strongIsDeep ? betaM(sec.d / sec.b) : 0;
  const worst = new Map<string, CheckRow>();
  const row = (key: string, title: string, clause: string, formula: string, demand: number, capacity: number, unit: string, inputs: CheckInput[], dm: Nbr7190Demand, steps: string[]) => {
    const ratio = capacity > 0 ? demand / capacity : Number.POSITIVE_INFINITY;
    const kept = worst.get(key);
    if (kept && (kept.ratio ?? 0) >= r3(ratio)) return;
    worst.set(key, {
      ...NBR7190, clause, title, titleKey: `check.timber.${key}`, formula, inputs, demand: r3(demand), capacity: r3(capacity), unit, ratio: r3(ratio), status: statusOfRatio(ratio),
      combination: dm.comboName, location: `x = ${dm.x.toFixed(2)} m`, derivation: steps,
    });
  };
  for (const dm of demands) {
    const k1 = kmod1(dm.shares), kmod = k1 * KMOD2[humidity];
    const fd = (v: number) => (kmod * v) / GAMMA_NORMAL;
    const ft = fd(ref.ft), fc = fd(ref.fc), fm = fd(ref.fb), fv = (kmod * ref.fv) / GAMMA_SHEAR;
    const eEf = kmod * ref.e;
    const fmLt = slenderB > 0 ? Math.min(fm, eEf / (slenderB * bM)) : fm;
    const sN = Math.abs(dm.n) / p.A / 1000, m1 = Math.abs(dm.mStrong) / p.S1 / 1000, m2 = Math.abs(dm.mWeak) / p.S2 / 1000;
    const tension = dm.n > 0 ? sN : 0, compression = dm.n < 0 ? sN : 0;
    const base = [`kmod = kmod1·kmod2 = ${k1.toFixed(2)}·${KMOD2[humidity].toFixed(2)} = ${kmod.toFixed(3)}`];
    const area = inp('A', p.A * 1e4, 'cm²');
    if (tension > 0) row('tension', 'Tension', '6.3.2', 'σNt,d ≤ ft0,d', tension, ft, 'MPa', [inp('Nt,d', dm.n, 'kN'), area, inp('ft0,k', ref.ft, 'MPa')], dm, [...base, `ft0,d = kmod·ft0,k/1.4 = ${ft.toFixed(2)} MPa`]);
    if (compression > 0) {
      const least = Math.min(c1.kc, c2.kc);
      row('compression', 'Compression', stocky ? '6.3.3' : '6.5.5', 'σNc,d ≤ kc·fc0,d', compression, least * fc, 'MPa',
        [inp('Nc,d', -dm.n, 'kN'), area, inp('fc0,k', ref.fc, 'MPa'), inp('E0,05', e05, 'MPa'), inp('λrel,x', c1.rel), inp('λrel,y', c2.rel), inp('kcx', c1.kc), inp('kcy', c2.kc)], dm,
        [...base, `fc0,d = kmod·fc0,k/1.4 = ${fc.toFixed(2)} MPa`, `λx = ${s1.toFixed(1)}, λy = ${s2.toFixed(1)}`]);
      row('slenderness', 'Slenderness', '6.5.3', 'λ ≤ 140', Math.max(s1, s2), 140, '', [inp('λx', s1), inp('λy', s2)], dm, []);
    }
    if (m1 > 0) {
      row('bendingStrong', 'Bending, strong axis', fmLt < fm ? '6.5.6' : '6.3.5', 'σMx,d ≤ fm,d', m1, fmLt, 'MPa', [inp('Mx,d', Math.abs(dm.mStrong), 'kN·m'), inp('W', p.S1 * 1e6, 'cm³'), inp('fm,k', ref.fb, 'MPa')], dm,
        [...base, `fm,d = kmod·fm,k/1.4 = ${fm.toFixed(2)} MPa`, ...(slenderB > 0 ? [`L1/b = ${slenderB.toFixed(1)}, βM = ${bM.toFixed(1)}, E0,ef/[(L1/b)·βM] = ${(eEf / (slenderB * bM)).toFixed(2)} MPa`] : [])]);
    }
    if (m2 > 0) row('bendingWeak', 'Bending, weak axis', '6.3.5', 'σMy,d ≤ fm,d', m2, fm, 'MPa', [inp('My,d', Math.abs(dm.mWeak), 'kN·m'), inp('W', p.S2 * 1e6, 'cm³'), inp('fm,k', ref.fb, 'MPa')], dm, base);
    const v = Math.hypot(dm.vStrong, dm.vWeak);
    if (v > 0) row('shear', 'Shear', '6.4', sec.round ? 'τd = 4·Vd/(3·A) ≤ fv0,d' : 'τd = 1.5·Vd/A ≤ fv0,d', (p.shear * v) / p.A / 1000, fv, 'MPa', [inp('Vd', v, 'kN'), area, inp('fv0,k', ref.fv, 'MPa')], dm, [...base, `fv0,d = kmod·fv0,k/1.8 = ${fv.toFixed(2)} MPa`]);

    const r1 = m1 / fmLt, r2 = m2 / fm;
    const bent = (n1: number, n2: number) => Math.max(n1 + r1 + p.kM * r2, n2 + p.kM * r1 + r2);
    const stresses = [inp('σN,d', sN, 'MPa'), inp('σMx,d', m1, 'MPa'), inp('σMy,d', m2, 'MPa'), inp('kM', p.kM)];
    if (tension > 0 && r1 + r2 > 0) row('tensionBending', 'Tension and bending', '6.3.6', 'σNt,d/ft0,d + σMx,d/fm,d + kM·σMy,d/fm,d ≤ 1', bent(tension / ft, tension / ft), 1, '', stresses, dm, base);
    else if (compression > 0 && r1 + r2 > 0) {
      const u = stocky ? bent((compression / fc) ** 2, (compression / fc) ** 2) : bent(compression / (c1.kc * fc), compression / (c2.kc * fc));
      row('compressionBending', 'Compression and bending', stocky ? '6.3.7' : '6.5.5', stocky ? '(σNc,d/fc0,d)² + σMx,d/fm,d + kM·σMy,d/fm,d ≤ 1' : 'σNc,d/(kc·fc0,d) + σMx,d/fm,d + kM·σMy,d/fm,d ≤ 1', u, 1, '', stresses, dm, base);
    } else if (r1 > 0 && r2 > 0) row('bendingBiaxial', 'Biaxial bending', '6.3.5', 'σMx,d/fm,d + kM·σMy,d/fm,d ≤ 1', bent(0, 0), 1, '', stresses, dm, base);
  }
  return [...worst.values()];
}
