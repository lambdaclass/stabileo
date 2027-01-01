/**
 * Reinforced masonry shear walls by TMS 402-22, strength design (chapter 9), with the reinforcement
 * chapter 7 prescribes for ordinary, intermediate and special walls. Lengths are in m, forces in kN,
 * stresses in MPa and steel areas in mm².
 */
import { statusOfRatio, type CheckInput, type CheckRow } from '../../../design-contract';
import { barArea, barsAlong, wallMoment, type WallSection } from './wall-section';

export const TMS402_CODE = 'tms-402';
export const TMS402_EDITION = '2022';

export type TmsUnit = 'clay' | 'concrete';
export type TmsWallClass = 'ordinary' | 'intermediate' | 'special';
export type TmsGrout = 'full' | 'partial';
export interface TmsLoad { name: string; n: number; v: number; m: number; /** Across the wall, kN·m per metre. */ across: number; seismic?: boolean }

export interface TmsWall {
  unit: TmsUnit; fm: number; fy: number; grout: TmsGrout; wallClass: TmsWallClass;
  L: number; t: number; h: number;
  loads: readonly TmsLoad[];
  /** D + 0,75·L, kN: the axial load of the limit on the vertical steel (9.3.5.6). */
  service: number;
  vertical: { endBars: number; endDia: number; dia: number; s: number };
  horizontal: { bars: number; barDia: number; s: number };
}
export interface TmsResult { rows: CheckRow[]; /** φ·Vn, φ·Mn and Pu of the combinations that govern each. */ shear: number; flexure: number; axial: number }

export const TMS_PHI = { shear: 0.8, compression: 0.65, tension: 0.9 } as const;
/** Usable strain of the masonry (9.3.2). */
export const TMS_STRAIN = { clay: 0.0035, concrete: 0.0025 } as const;
/** Em over f'm (4.2.2). */
export const TMS_MODULUS = { clay: 700, concrete: 900 } as const;
const PARTIAL_SHEAR = 0.7;
const FACE_SHELL = 0.032, GROUTED_CELL = 0.2;
const NO4 = barArea(12.7);
const IN48 = 1.219, IN120 = 3.048;
const ES = 200000;

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const inp = (symbol: string, value: number, unit?: string): CheckInput => ({ symbol, value: r3(value), ...(unit ? { unit } : {}) });
function row(key: string, title: string, clause: string, formula: string, demand: number, capacity: number, unit: string, inputs: CheckInput[] = []): CheckRow {
  const ratio = capacity > 0 ? Math.max(0, demand) / capacity : demand > 0 ? Number.POSITIVE_INFINITY : 0;
  const small = unit === '—' ? (v: number) => Math.round(v * 1e5) / 1e5 : r3;
  return { code: TMS402_CODE, edition: TMS402_EDITION, clause, title, titleKey: `check.tms402.${key}`, formula, inputs, demand: small(demand), capacity: small(capacity), unit, ratio: r3(ratio), status: statusOfRatio(ratio) };
}

/** Net section over the gross one: all of it with every cell grouted; else the face shells and the grouted cells, one per vertical bar. */
export function netShare(t: number, grout: TmsGrout, s: number): number {
  if (grout === 'full') return 1;
  const shells = Math.min(1, (2 * FACE_SHELL) / t);
  return shells + (1 - shells) * Math.min(1, GROUTED_CELL / s);
}

/** φ by the strain of the farthest bar (Table 9.1.4). */
export function tmsPhi(tension: number, fy: number): number {
  const y = fy / ES;
  return Math.min(TMS_PHI.tension, Math.max(TMS_PHI.compression, TMS_PHI.compression + (0.25 * (tension - y)) / 0.003));
}

/** Pn, kN, with the bars left out: they are not tied (9.3.3.1.1). */
export function tmsAxial(fm: number, an: number, h: number, t: number): number {
  const q = h / (t / Math.sqrt(12)), squash = 0.8 * 0.8 * fm * 1000 * an;
  return q <= 99 ? squash * (1 - (q / 140) ** 2) : squash * (70 / q) ** 2;
}

export interface TmsShear { vnm: number; vns: number; limit: number; vn: number; ratio: number }
/** Vn, kN (9.3.3.1.2): `anv` in m², `av` per layer in mm², `s` in m. */
export function tmsShear(i: { fm: number; fy: number; anv: number; dv: number; v: number; m: number; n: number; av: number; s: number; grout: TmsGrout }): TmsShear {
  const slender = Math.abs(i.v) > 1e-9 ? Math.min(1, Math.abs(i.m) / (Math.abs(i.v) * i.dv)) : 1;
  const root = 1000 * i.anv * Math.sqrt(i.fm), gamma = i.grout === 'full' ? 1 : PARTIAL_SHEAR;
  const vnm = Math.max(0, 0.083 * (4 - 1.75 * slender) * root + 0.25 * i.n), vns = (0.5 * i.av * i.fy * i.dv) / i.s / 1000;
  const limit = 0.083 * (slender <= 0.25 ? 6 : 6 - (2 * (slender - 0.25)) / 0.75) * root * gamma;
  return { vnm, vns, limit, vn: Math.min((vnm + vns) * gamma, limit), ratio: slender };
}

/** Bending across a wall with its bars in the middle, kN·m per metre, with the moment its deflection adds (9.3.4.4). */
function across(w: TmsWall, share: number, pu: number, mu: number): { demand: number; capacity: number } {
  const as = barArea(w.vertical.dia) / w.vertical.s, d = w.t / 2, axial = pu / w.L, p = Math.max(0, axial), f = 0.8 * w.fm * 1000;
  const phi = TMS_PHI.tension, force = Math.max(0, (as * w.fy) / 1000 + axial / phi), a = force / f, capacity = phi * force * (d - a / 2);
  const em = TMS_MODULUS[w.unit] * w.fm, n = ES / em, steel = as / 1e6 + (p * w.t) / (w.fy * 1000 * 2 * d), c = a / 0.8;
  const cracked = n * steel * (d - c) ** 2 + c ** 3 / 3, whole = w.t ** 3 / 12, cracking = (p / (share * w.t)) * (w.t ** 2 / 6);
  const inertia = mu < cracking ? 0.75 * share * whole : Math.min(cracked, 0.75 * whole), critical = (Math.PI ** 2 * em * 1000 * inertia) / w.h ** 2;
  return { demand: p < critical ? mu / (1 - p / critical) : Number.POSITIVE_INFINITY, capacity: Math.max(0, capacity) };
}

const worst = <T extends { demand: number; capacity: number }>(list: readonly T[]): T | undefined =>
  list.reduce<T | undefined>((a, x) => (!a || x.demand / Math.max(x.capacity, 1e-9) > a.demand / Math.max(a.capacity, 1e-9) ? x : a), undefined);

export function tms402Wall(w: TmsWall): TmsResult {
  const rows: CheckRow[] = [], share = netShare(w.t, w.grout, w.vertical.s), an = share * w.L * w.t, special = w.wallClass === 'special';
  const bars = barsAlong(w.L, w.vertical), section: WallSection = { L: w.L, b: share * w.t, bars, fy: w.fy, stress: 0.8 * w.fm, depth: 0.8, strain: TMS_STRAIN[w.unit] };
  const av = w.horizontal.bars * barArea(w.horizontal.barDia), dv = w.L, yieldStrain = w.fy / ES;

  const pu = Math.max(0, ...w.loads.map((l) => l.n)), phiPn = TMS_PHI.compression * tmsAxial(w.fm, an, w.h, w.t);
  rows.push(row('axial', 'Axial load with slenderness', '9.3.3.1.1', 'Pu ≤ φ·0,80·[0,80·f\'m·An]·[1 − (h/140r)²]; h/r > 99: (70r/h)²', pu, phiPn, 'kN', [inp('An', an, 'm²'), inp('h/r', w.h / (w.t / Math.sqrt(12))), inp('φ', TMS_PHI.compression)]));

  const strength = w.loads.map((l) => {
    const s = wallMoment(section, l.n), phi = s ? tmsPhi(s.tension, w.fy) : TMS_PHI.compression;
    return { l, mn: s?.M ?? 0, phi, demand: Math.abs(l.m), capacity: phi * (s?.M ?? 0) };
  });
  const bend = worst(strength);
  if (bend) rows.push(row('flexure', 'In-plane flexure with axial load', '9.1.4, 9.3.3.1.1', 'Mu ≤ φ·Mn; 0,80·f\'m; a = 0,80·c', bend.demand, bend.capacity, 'kN·m', [inp('Pu', bend.l.n, 'kN'), inp('φ', bend.phi), inp('Mn', bend.mn, 'kN·m')]));

  const pull = Math.max(0, ...w.loads.map((l) => -l.n));
  if (pull > 1e-9) rows.push(row('tension', 'Tension', '9.1.4, 9.3.3.1.1', 'Tu ≤ φ·As·fy', pull, (TMS_PHI.tension * bars.reduce((a, b) => a + b.area, 0) * w.fy) / 1000, 'kN', [inp('φ', TMS_PHI.tension)]));

  const cuts = strength.map(({ l, mn }) => {
    const s = tmsShear({ fm: w.fm, fy: w.fy, anv: an, dv, v: l.v, m: l.m, n: l.n, av, s: w.horizontal.s, grout: w.grout });
    const v = Math.abs(l.v), developed = Math.abs(l.m) > 1e-9 ? (1.25 * mn * v) / Math.abs(l.m) : Infinity;
    return { l, s, demand: v, capacity: TMS_PHI.shear * s.vn, asked: Math.min(developed, 2 * v) };
  });
  const cut = worst(cuts);
  if (cut) rows.push(row('shear', 'In-plane shear', '9.3.3.1.2', 'Vu ≤ φ·γg·(Vnm + Vns); Vnm = 0,083·[4 − 1,75·Mu/(Vu·dv)]·An·√f\'m + 0,25·Pu; Vns = 0,5·(Av/s)·fy·dv', cut.demand, cut.capacity, 'kN',
    [inp('Mu/(Vu·dv)', cut.s.ratio), inp('Vnm', cut.s.vnm, 'kN'), inp('Vns', cut.s.vns, 'kN'), inp('Vn,max', cut.s.limit, 'kN'), inp('γg', w.grout === 'full' ? 1 : PARTIAL_SHEAR), inp('φ', TMS_PHI.shear)]));
  if (special) {
    const ask = worst(cuts.filter((c) => c.l.seismic !== false).map((c) => ({ ...c, demand: c.asked })));
    if (ask) rows.push(row('shearCapacity', 'Shear at the wall\'s flexural strength', '7.3.2.5.1', 'min(1,25·Mn·Vu/Mu; 2,0·Vu) ≤ φ·Vn', ask.demand, ask.capacity, 'kN', [inp('Vu', Math.abs(ask.l.v), 'kN')]));
  }

  const rhoV = bars.reduce((a, b) => a + b.area, 0) / (w.L * w.t * 1e6), rhoH = av / (w.horizontal.s * w.t * 1e6), sv = Math.min(w.vertical.s, w.L);
  rows.push(row('verticalSteel', 'Vertical steel against the horizontal', '9.3.5.2', 'ρv ≥ ρh/3', rhoH / 3, rhoV, '—'));
  const third = Math.min(w.L / 3, w.h / 3, IN48);
  const maxH = special ? Math.min(third, dv / 2) : Math.min(IN48, dv / 2), maxV = special ? third : w.wallClass === 'intermediate' ? IN48 : IN120;
  rows.push(row('spacingH', 'Spacing of the horizontal bars', special ? '7.3.2.5, 9.3.3.2.3' : '9.3.3.2.3', special ? 's ≤ min(L/3; h/3; dv/2; 1219 mm)' : 's ≤ min(dv/2; 1219 mm)', w.horizontal.s * 1000, maxH * 1000, 'mm'));
  rows.push(row('spacingV', 'Spacing of the vertical bars', special ? '7.3.2.5' : w.wallClass === 'intermediate' ? '7.3.2.4' : '7.3.2.3', special ? 's ≤ min(L/3; h/3; 1219 mm)' : `s ≤ ${Math.round(maxV * 1000)} mm`, sv * 1000, maxV * 1000, 'mm'));
  const least = Math.min(av, barArea(w.vertical.dia), w.vertical.endBars * barArea(w.vertical.endDia));
  if (least < NO4 - 1e-6) rows.push(row('minBar', 'Least bar, vertical and horizontal', '7.3.2.3, 7.3.2.5', 'As ≥ No. 4 (Ø12,7 mm)', NO4, least, 'mm²'));
  if (special) {
    rows.push(row('rhoH', 'Horizontal steel ratio', '7.3.2.5', 'ρh ≥ 0,0007', 0.0007, rhoH, '—'));
    rows.push(row('rhoV', 'Vertical steel ratio', '7.3.2.5', 'ρv ≥ 0,0007', 0.0007, rhoV, '—'));
    rows.push(row('rhoTotal', 'Steel ratio, both ways', '7.3.2.5', 'ρv + ρh ≥ 0,002', 0.002, rhoV + rhoH, '—'));
  }
  if (w.wallClass !== 'ordinary') {
    const alpha = special ? 4 : 3, light = Math.max(0, ...w.loads.map((l) => {
      const r = Math.abs(l.v) > 1e-9 ? Math.abs(l.m) / (Math.abs(l.v) * dv) : Infinity;
      return Math.max(Math.max(0, l.n) / (0.1 * w.L * w.t * w.fm * 1000), Math.min(r, Math.max(Math.abs(l.v) / (0.249 * an * Math.sqrt(w.fm) * 1000), r / 3)));
    }));
    const s = wallMoment(section, w.service), strain = s ? (alpha * yieldStrain) / Math.max(s.tension, 1e-9) : Infinity;
    rows.push(light <= strain
      ? row('maxSteel', 'Most vertical steel', '9.3.5.6.1', 'Pu ≤ 0,10·Ag·f\'m; Mu/(Vu·dv) ≤ 1 | Vu ≤ 0,25·An·√f\'m, Mu/(Vu·dv) ≤ 3', light, 1, '—')
      : row('maxSteel', 'Most vertical steel', '9.3.5.6', `εs ≥ ${alpha}·εy at the farthest bar under D + 0,75·L`, alpha * yieldStrain, s ? Math.max(0, s.tension) : 0, '—'));
  }
  const out = worst(w.loads.map((l) => ({ l, ...across(w, share, l.n, Math.abs(l.across)) })));
  if (out && Math.abs(out.l.across) > 1e-9) rows.push(row('outOfPlane', 'Bending across the wall', '9.3.4.4', 'Mu/(1 − Pu/Pe) ≤ φ·(Pu/φ + As·fy)·(d − a/2)', out.demand, out.capacity, 'kN·m/m', [inp('Pu', out.l.n / w.L, 'kN/m')]));
  const stress = pu / (w.L * w.t) / 1000, slender = w.h / w.t > 30;
  rows.push(row('axialStress', 'Axial stress of a slender wall', '9.3.4.4.2', slender ? 'Pu/Ag ≤ 0,05·f\'m, h/t > 30' : 'Pu/Ag ≤ 0,20·f\'m', stress, (slender ? 0.05 : 0.2) * w.fm, 'MPa'));
  return { rows, shear: cut?.capacity ?? 0, flexure: bend?.capacity ?? 0, axial: pu };
}
