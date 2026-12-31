/**
 * Load-bearing masonry walls by EN 1996-1-1 (confined: 6.9, 8.4; reinforced: 6.6, 6.7, 8.2) with the
 * additional rules of EN 1998-1, 9.5 where an earthquake acts. Recommended values of both; a
 * country's Annex may change them. Lengths in m, forces in kN, stresses in MPa, steel areas in mm².
 */
import { statusOfRatio, type CheckInput, type CheckRow } from '../../../design-contract';
import { barArea, barsAlong, wallMoment, type WallBar } from './wall-section';

export const EC6_CODE = 'en-1996-1-1';
export const EC6_EDITION = '2005';
export const EC8_EDITION = '2004';

export type Ec6Unit = 'clay' | 'silicate' | 'concrete';
export type Ec6Group = 1 | 2 | 3 | 4;

/** Table 3.3, general purpose mortar. Calcium silicate units are of groups 1 and 2 only. */
export const EC6_K: Record<Ec6Unit, readonly number[]> = { clay: [0.55, 0.45, 0.35, 0.35], silicate: [0.55, 0.45], concrete: [0.55, 0.45, 0.4, 0.35] };

/** fk (3.2), fvk0 (Table 3.4) and fxk1 (3.6.3) by the unit, its group, its strength fb and the mortar's fm, MPa. */
export function ec6Strengths(unit: Ec6Unit, group: Ec6Group, fb: number, mortar: number): { fk: number; fvk0: number; fxk1: number } {
  const ks = EC6_K[unit], k = ks[Math.min(group, ks.length) - 1]!, b = Math.min(fb, 75), m = Math.min(mortar, 20, 2 * b);
  const initial = { clay: [0.1, 0.2, 0.3], silicate: [0.1, 0.15, 0.2], concrete: [0.1, 0.15, 0.2] }[unit];
  return { fk: k * b ** 0.7 * m ** 0.3, fvk0: initial[mortar >= 10 ? 2 : mortar >= 2.5 ? 1 : 0]!, fxk1: unit === 'clay' || mortar >= 5 ? 0.1 : 0.05 };
}

export interface Ec6Tie { b: number; h: number; bars: number; barDia: number; tieDia: number; s: number }
export interface Ec6Load { name: string; n: number; v: number; m: number; /** Across the wall, kN·m per metre. */ across: number; seismic?: boolean }
export interface Ec6Wall {
  kind: 'confined' | 'reinforced';
  unit: Ec6Unit; group: Ec6Group; fb: number; mortar: number;
  fk: number; fvk0: number; fxk1: number;
  /** Partial factor of the masonry away from earthquakes (2.4.3). */
  gammaM: number;
  fck: number; fyk: number;
  L: number; t: number; h: number;
  loads: readonly Ec6Load[];
  /** An earthquake acts on the building, so EN 1998-1 adds its rules. */
  seismic: boolean;
  /** Tie columns: where each stands from one end of the wall, m, and the longest distance between two (axes). */
  columns?: { at: readonly number[]; lm: number; tie: Ec6Tie };
  beam?: Ec6Tie;
  vertical?: { endBars: number; endDia: number; dia: number; s: number };
  horizontal?: { bars: number; barDia: number; s: number };
}
export interface Ec6Result { rows: CheckRow[]; shear: number; axial: number }

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const inp = (symbol: string, value: number, unit?: string): CheckInput => ({ symbol, value: r3(value), ...(unit ? { unit } : {}) });
function row(key: string, title: string, clause: string, formula: string, demand: number, capacity: number, unit: string, inputs: CheckInput[] = []): CheckRow {
  const ratio = capacity > 0 ? Math.max(0, demand) / capacity : demand > 0 ? Number.POSITIVE_INFINITY : 0, eight = clause.startsWith('EN 1998');
  const small = unit === '—' ? (v: number) => Math.round(v * 1e5) / 1e5 : r3;
  return { code: eight ? 'en-1998-1' : EC6_CODE, edition: eight ? EC8_EDITION : EC6_EDITION, clause, title, titleKey: `check.ec6.${key}`, formula, inputs, demand: small(demand), capacity: small(capacity), unit, ratio: r3(ratio), status: statusOfRatio(ratio) };
}
const missing = (key: string, title: string, clause: string, formula: string): CheckRow =>
  ({ code: EC6_CODE, edition: EC6_EDITION, clause, title, titleKey: `check.ec6.${key}`, formula, inputs: [], ratio: null, status: 'notVerified' });

/** Partial factors: of the masonry and of the steel, in an earthquake (EN 1998-1, 9.6(3)) and away from one. */
export const ec6Partial = (gammaM: number, seismic: boolean): { m: number; s: number } => (seismic ? { m: Math.max(1.5, (2 / 3) * gammaM), s: 1 } : { m: gammaM, s: 1.15 });

/** Φ, the least of the wall's ends (6.4) and its mid-height (Annex G, E = 1000·fk), for an eccentricity e already with einit. */
export function ec6Reduction(e: number, t: number, hef: number): number {
  const q = Math.max(e, 0.05 * t) / t, a = 1 - 2 * q;
  if (a <= 0) return 0;
  const u = Math.max(0, (hef / t - 2) / (23 - 37 * q));
  return Math.min(a, a * Math.exp((-u * u) / 2));
}

/** fvk (3.5), its perpend joints filled, MPa. */
export const ec6ShearStrength = (fvk0: number, sigma: number, fb: number): number => Math.min(fvk0 + 0.4 * Math.max(0, sigma), 0.065 * fb);

/** VRd,c of a tie column with its bars left out (6.9.2(2); EN 1992-1-1, 6.2.2, vmin), kN. */
export function ec6ConcreteShear(b: number, h: number, fck: number): number {
  const d = Math.max(0.02, h - 0.03), k = Math.min(2, 1 + Math.sqrt(0.2 / d));
  return 0.035 * k ** 1.5 * Math.sqrt(fck) * 1000 * b * d;
}

const worst = <T extends { demand: number; capacity: number }>(list: readonly T[]): T | undefined =>
  list.reduce<T | undefined>((a, x) => (!a || x.demand / Math.max(x.capacity, 1e-9) > a.demand / Math.max(a.capacity, 1e-9) ? x : a), undefined);

function vertical(rows: CheckRow[], w: Ec6Wall): void {
  const area = w.L * w.t, small = Math.min(1, 0.7 + 3 * area);
  const list = w.loads.filter((l) => l.n > 0 || Math.abs(l.across) > 1e-9).map((l) => {
    const g = ec6Partial(w.gammaM, !!l.seismic), fd = (w.fk / g.m) * small, n = Math.max(0, l.n), init = w.h / 450, m = Math.abs(l.across) * w.L;
    const hold = (e: number) => ec6Reduction(e, w.t, w.h) * fd * 1000 * area;
    const eccentric = { demand: n, capacity: n > 1e-9 ? hold(m / n + init) : 0, e: n > 1e-9 ? m / n + init : 0 };
    const bend = { demand: m / w.L, capacity: (Math.max(0, w.fxk1 / g.m + Math.min(l.n / area / 1000, 0.2 * fd)) * 1000 * w.t ** 2) / 6 }, centred = { demand: n, capacity: hold(init), e: init };
    const a = eccentric.capacity > 0 ? n / eccentric.capacity : n > 0 ? Infinity : 0, b = Math.max(n / Math.max(centred.capacity, 1e-9), bend.demand / Math.max(bend.capacity, 1e-9));
    return a <= b && n > 0 ? { ...eccentric, bend: null } : { ...centred, bend };
  });
  const axial = worst(list), bending = worst(list.flatMap((x) => (x.bend ? [x.bend] : [])));
  if (axial) rows.push(row('axial', 'Axial load with slenderness', '6.1.2', 'NEd ≤ Φ·t·L·fd', axial.demand, axial.capacity, 'kN', [inp('fk', w.fk, 'MPa'), inp('e', axial.e * 1000, 'mm'), inp('hef/t', w.h / w.t)]));
  if (bending && bending.demand > 1e-9) rows.push(row('outOfPlane', 'Bending across the wall', '6.3.1', 'MEd ≤ (fxk1/γM + σd)·t²/6', bending.demand, bending.capacity, 'kN·m/m', [inp('fxk1', w.fxk1, 'MPa')]));
}

function flexure(rows: CheckRow[], w: Ec6Wall, bars: readonly WallBar[]): void {
  const turned = bars.map((b) => ({ ...b, x: w.L - b.x }));
  const most = w.group === 1 && w.unit !== 'concrete' ? 0.4 : 0.3;
  const list = w.loads.flatMap((l) => [bars, turned].map((at) => {
    const g = ec6Partial(w.gammaM, !!l.seismic), fd = w.fk / g.m, d = Math.max(...at.map((b) => b.x));
    const s = wallMoment({ L: w.L, b: w.t, bars: at, fy: w.fyk / g.s, stress: fd, depth: 0.8, strain: w.group === 1 ? 0.0035 : 0.002 }, l.n);
    return { l, demand: Math.abs(l.m), capacity: Math.min(s?.M ?? 0, most * fd * 1000 * w.t * d * d) };
  }));
  const at = worst(list);
  if (at) rows.push(row('flexure', 'In-plane flexure with axial load', w.kind === 'confined' ? '6.9.2(1)' : '6.6.2', `MEd ≤ MRd; λ·x = 0,8·x; MRd ≤ ${most === 0.4 ? '0,4' : '0,3'}·fd·t·d²`, at.demand, at.capacity, 'kN·m', [inp('NEd', at.l.n, 'kN'), inp('fk', w.fk, 'MPa')]));
  const steel = bars.reduce((a, b) => a + b.area, 0);
  const pull = worst(w.loads.filter((l) => l.n < -1e-9).map((l) => ({ demand: -l.n, capacity: (steel * w.fyk) / ec6Partial(w.gammaM, !!l.seismic).s / 1000 })));
  if (pull) rows.push(row('tension', 'Tension', w.kind === 'confined' ? '6.9.2(1)' : '6.6.2', 'NEd ≤ As·fyd', pull.demand, pull.capacity, 'kN'));
}

function shear(rows: CheckRow[], w: Ec6Wall): number {
  const depth = w.columns ? w.columns.at.length * w.columns.tie.h : 0, length = Math.max(0, w.L - depth);
  const list = w.loads.map((l) => {
    const g = ec6Partial(w.gammaM, !!l.seismic), sigma = Math.max(0, l.n) / (w.L * w.t) / 1000, fvk = ec6ShearStrength(w.fvk0, sigma, w.fb);
    const masonry = (fvk / g.m) * 1000 * w.t * length, tie = w.columns ? w.columns.at.length * ec6ConcreteShear(w.columns.tie.b, w.columns.tie.h, w.fck) : 0;
    const rho = w.horizontal ? (w.horizontal.bars * barArea(w.horizontal.barDia)) / (w.horizontal.s * w.t * 1e6) : 0;
    const steel = w.kind === 'reinforced' && w.horizontal && rho >= 0.0005 ? (0.9 * w.horizontal.bars * barArea(w.horizontal.barDia) * (w.h / w.horizontal.s) * (w.fyk / g.s)) / 1000 * Math.min(1, w.L / w.h) : 0;
    return { demand: Math.abs(l.v), capacity: w.kind === 'confined' ? masonry + tie : Math.min(masonry + steel, 2000 * w.t * w.L), fvk, masonry, tie, steel };
  });
  const at = worst(list);
  if (!at) return 0;
  rows.push(w.kind === 'confined'
    ? row('shear', 'In-plane shear', '6.9.2(2)', 'VEd ≤ fvk/γM·t·l + ΣVRd,c; fvk = fvk0 + 0,4·σd ≤ 0,065·fb', at.demand, at.capacity, 'kN', [inp('fvk', at.fvk, 'MPa'), inp('VRd,m', at.masonry, 'kN'), inp('ΣVRd,c', at.tie, 'kN')])
    : row('shear', 'In-plane shear', '6.7.2', 'VEd ≤ fvd·t·l + 0,9·Asw·fyd ≤ 2,0 N/mm²·t·l', at.demand, at.capacity, 'kN', [inp('fvk', at.fvk, 'MPa'), inp('VRd1', at.masonry, 'kN'), inp('VRd2', at.steel, 'kN')]));
  return at.capacity;
}

function tieRows(rows: CheckRow[], el: 'column' | 'beam', c: Ec6Tie, seismic: boolean): void {
  const name = el === 'column' ? 'Tie column' : 'Tie beam', area = c.b * c.h * 1e6, as = c.bars * barArea(c.barDia), cl = seismic ? 'EN 1998-1, 9.5.3' : '8.4';
  rows.push(row(`${el}Section`, `${name} section`, '8.4(4)', 'b, h ≥ 150 mm; A ≥ 0,02 m²', Math.max(0.15 / c.b, 0.15 / c.h, 20000 / area), 1, '—', [inp('b', c.b * 1000, 'mm'), inp('h', c.h * 1000, 'mm')]));
  rows.push(row(`${el}Steel`, `${name} minimum steel`, seismic ? `${cl}(6)` : '8.4(4)', seismic ? 'As ≥ max(1 %·A; 300 mm²)' : 'As ≥ max(0,8 %·A; 200 mm²)', seismic ? Math.max(0.01 * area, 300) : Math.max(0.008 * area, 200), as, 'mm²'));
  const s = seismic ? 0.15 : 0.3;
  rows.push(row(`${el}Ties`, `${name} stirrups`, seismic ? `${cl}(7)` : '8.4(4)', `Ø ≥ 6 mm; s ≤ ${s * 1000} mm`, Math.max(6 / c.tieDia, c.s / s), 1, '—', [inp('Ø', c.tieDia, 'mm'), inp('s', c.s * 1000, 'mm')]));
}

export function ec6Wall(w: Ec6Wall): Ec6Result {
  const rows: CheckRow[] = [], hef = w.h;
  if (w.seismic) {
    rows.push(row('thickness', 'Wall thickness', 'EN 1998-1, 9.5.1(5)', 'tef ≥ 240 mm', 0.24, w.t, 'm'));
    rows.push(row('slenderness', 'Slenderness of the wall', 'EN 1998-1, 9.5.1(5)', 'hef/tef ≤ 15', hef / w.t, 15, '—'));
    if (w.kind === 'confined') rows.push(row('length', 'Wall length', 'EN 1998-1, 9.5.1(5)', 'l/h ≥ 0,3', 0.3, w.L / w.h, '—'));
    rows.push(row('units', 'Strength of the units', 'EN 1998-1, 9.2.2', 'fb ≥ 5 MPa', 5, w.fb, 'MPa'));
    rows.push(row('mortar', 'Strength of the mortar', 'EN 1998-1, 9.2.3', w.kind === 'confined' ? 'fm ≥ 5 MPa' : 'fm ≥ 10 MPa', w.kind === 'confined' ? 5 : 10, w.mortar, 'MPa'));
  } else rows.push(row('slenderness', 'Slenderness of the wall', '5.5.1.4', 'hef/tef ≤ 27', hef / w.t, 27, '—'));
  vertical(rows, w);
  let capacity = 0;
  if (w.kind === 'confined') {
    if (w.columns && w.columns.at.length >= 2) {
      const { tie, at, lm } = w.columns;
      flexure(rows, w, at.map((x) => ({ x, area: tie.bars * barArea(tie.barDia) })));
      capacity = shear(rows, w);
      rows.push(row('columnSpacing', 'Tie column spacing', '8.4(3)', '≤ 4 m', lm, 4, 'm'));
      tieRows(rows, 'column', tie, w.seismic);
    } else rows.push(missing('columns', 'Tie columns', '8.4(1)', ''));
    rows.push(row('midBeam', 'Panel height', '8.4(3)', '≤ 4 m between tie beams', w.h, 4, 'm'));
    if (w.beam) tieRows(rows, 'beam', w.beam, w.seismic); else rows.push(missing('beam', 'Tie beam', '8.4(1)', ''));
  } else if (w.vertical && w.horizontal) {
    const v = w.vertical, hz = w.horizontal, bars = barsAlong(w.L, v), cl = w.seismic ? 'EN 1998-1, 9.5.4' : '8.2.3';
    flexure(rows, w, bars);
    capacity = shear(rows, w);
    rows.push(row('rhoH', 'Horizontal steel ratio', w.seismic ? `${cl}(4)` : '8.2.3(5)', 'ρh ≥ 0,05 %', 0.0005, (hz.bars * barArea(hz.barDia)) / (hz.s * w.t * 1e6), '—'));
    rows.push(row('rhoV', 'Vertical steel ratio', w.seismic ? `${cl}(6)` : '8.2.3(1)', w.seismic ? 'ρv ≥ 0,08 %' : 'ρv ≥ 0,05 %', w.seismic ? 0.0008 : 0.0005, bars.reduce((a, b) => a + b.area, 0) / (w.L * w.t * 1e6), '—'));
    rows.push(row('spacingH', 'Spacing of the horizontal bars', w.seismic ? `${cl}(1)` : '8.2.7(3)', 's ≤ 600 mm', hz.s * 1000, 600, 'mm'));
    rows.push(row('spacingV', 'Spacing of the vertical bars', '8.2.7(3)', 's ≤ 600 mm', Math.min(v.s, w.L) * 1000, 600, 'mm'));
    if (w.seismic) rows.push(row('endBars', 'Bars at each end', `${cl}(8)`, 'As ≥ 200 mm²', 200, v.endBars * barArea(v.endDia), 'mm²'));
  } else rows.push(missing('reinforcement', 'Reinforcement of the wall', '6.6', ''));
  return { rows, shear: capacity, axial: Math.max(0, ...w.loads.map((l) => l.n)) };
}
