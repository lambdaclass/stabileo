/** The check rows of a composite member by NBR 8800:2024: beams by Annex L, columns by Annex M. */
import { statusOfRatio, type CheckInput, type CheckRow } from '../../../../design-contract';
import type { SteelDesignParams } from '../../argentina/cirsoc301';
import type { CompositeSpec, SteelShape } from '../../../design/materials/composite';
import { beamStrength, leastInteraction, slabShear, type BeamSpec } from './composite-beam';
import { columnStrength, creepMoment, E_STEEL } from './composite-column';
import type { Axis, ColumnSpec } from './composite-section';
import { flexureStrength } from './flexure';
import { GAMMA_A1, nbrSection, type NbrSection } from './section';
import { shearStrength } from './shear';

export interface NbrCompositeDemand { n: number; vStrong: number; vWeak: number; mStrong: number; mWeak: number; comboName: string; x: number }
export interface NbrCompositeGeometry { L: number; Lb: number; kStrong?: number; kWeak?: number }

export const NBR8800_COMPOSITE = { code: 'nbr-8800', edition: '2024' } as const;
const SMALL_AXIAL = 0.05;

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const inp = (symbol: string, value: number, unit?: string): CheckInput => ({ symbol, value: r3(value), ...(unit ? { unit } : {}) });

class Rows {
  private worst = new Map<string, CheckRow>();
  add(key: string, title: string, clause: string, formula: string, demand: number, capacity: number, unit: string, inputs: CheckInput[], dm?: NbrCompositeDemand, steps: string[] = []): void {
    const ratio = capacity > 0 ? demand / capacity : demand > 0 ? Infinity : 0, prior = this.worst.get(key);
    if (prior && (prior.ratio ?? 0) >= ratio) return;
    this.worst.set(key, {
      ...NBR8800_COMPOSITE, clause, title, titleKey: `check.composite.${key}`, formula, inputs, demand: r3(demand), capacity: r3(capacity), unit, ratio: r3(ratio), status: statusOfRatio(ratio),
      ...(dm ? { combination: dm.comboName, location: `x = ${dm.x.toFixed(2)} m` } : {}), ...(steps.length ? { derivation: steps } : {}),
    });
  }
  hold(key: string, title: string, clause: string, formula: string, status: 'unsupported' | 'notVerified'): void {
    this.worst.set(key, { ...NBR8800_COMPOSITE, clause, title, titleKey: `check.composite.${key}`, formula, inputs: [], ratio: null, status });
  }
  list(): CheckRow[] { return [...this.worst.values()]; }
}

function steelMember(s: SteelShape, geo: NbrCompositeGeometry): { p: SteelDesignParams; sec: NbrSection } | null {
  const tw = s.tw ?? s.t ?? 0, tf = s.tf ?? s.t ?? 0;
  const p: SteelDesignParams = { Fy: s.fy, Fu: s.fu ?? s.fy * 1.25, E: E_STEEL, A: s.a, Iz: s.iy, Iy: s.iz, h: s.h, b: s.b, tw, tf, L: geo.L, Lb: geo.Lb, builtUp: s.rolled === false };
  const sec = nbrSection(p, s.kind);
  return sec && { p, sec };
}

function shearRow(rows: Rows, m: { p: SteelDesignParams; sec: NbrSection }, clause: string, demands: readonly NbrCompositeDemand[]): void {
  const cap = { strong: shearStrength(m.p, m.sec, 'strong', []), weak: shearStrength(m.p, m.sec, 'weak', []) };
  for (const dm of demands) for (const [axis, v] of [['strong', dm.vStrong], ['weak', dm.vWeak]] as const) {
    if (Math.abs(v) > 0) rows.add('shear', 'Shear', `${clause}, ${cap[axis].clause}`, 'VSd ≤ VRd (steel)', Math.abs(v), cap[axis].Vrd, 'kN', [inp('Cv', cap[axis].Cv)], dm);
  }
}

function beamRows(s: SteelShape, spec: BeamSpec, geo: NbrCompositeGeometry, demands: readonly NbrCompositeDemand[]): CheckRow[] {
  const rows = new Rows(), m = s.kind === 'I' && s.tf && s.tw ? steelMember(s, geo) : null;
  if (!m) { rows.hold('beamShape', 'Composite beam', 'L.1.1', 'I', 'unsupported'); return rows.list(); }
  const slender = m.sec.h / m.sec.tw, limit = 3.76 * Math.sqrt(E_STEEL / s.fy);
  if (slender > limit) { rows.hold('beamShape', 'Composite beam', 'L.2.3.1.1.3', `h/tw = ${slender.toFixed(1)} > 3,76·√(E/fy) = ${limit.toFixed(1)}`, 'unsupported'); return rows.list(); }
  if (spec.deck && (spec.deck.hF > 0.075 || spec.tc < 0.05)) { rows.hold('beamShape', 'Composite beam', 'L.2.6.1', 'hF ≤ 75 mm; tc ≥ 50 mm', 'unsupported'); return rows.list(); }
  const b = beamStrength(s, spec), sag = Math.max(0, ...demands.map((d) => d.mStrong));
  const steps = [
    `fyd = ${(s.fy / GAMMA_A1).toFixed(1)} MPa, ηc·fcd = ${b.fcd.toFixed(2)} MPa`, `Fhd = min(Aa·fyd; 0,85·ηc·fcd·b·tc) = ${b.Fhd.toFixed(0)} kN`,
    ...(spec.studs ? [`QRd = ${b.Qrd.toFixed(1)} kN (L.4.2.1), ηi = ${b.eta.toFixed(2)}`] : ['ηi = 1']), `a = ${(b.a * 100).toFixed(1)} cm`,
  ];
  const hog = flexureStrength(m.p, m.sec, 'strong', []);
  for (const dm of demands) {
    if (dm.mStrong > 0) rows.add('beamPositive', 'Positive flexure, composite', 'L.2.3.1.1.1', 'MSd ≤ MRd (γa1 = 1,10; γc = 1,40)', dm.mStrong, b.Mrd, 'kN·m', [inp('b', spec.bEff, 'm'), inp('tc', spec.tc * 100, 'cm'), inp('fck', spec.fc, 'MPa'), inp('ηi', b.eta)], dm, steps);
    if (dm.mStrong < 0) {
      if ('refused' in hog) rows.hold('beamNegative', 'Negative flexure, steel section', hog.clause, 'MSd ≤ MRd', 'unsupported');
      else rows.add('beamNegative', 'Negative flexure, steel section', `L.2.4, ${hog.clause}`, 'MSd ≤ MRd (steel)', -dm.mStrong, hog.Mrd, 'kN·m', [inp('Lb', geo.Lb, 'm')], dm);
    }
    if (Math.abs(dm.n) > SMALL_AXIAL * s.a * s.fy * 1e3 / GAMMA_A1) rows.hold('interaction', 'Axial force and flexure', '5.5.1', `N = ${dm.n.toFixed(0)} kN`, 'unsupported');
  }
  shearRow(rows, m, 'L.3.1', demands);
  if (spec.studs) {
    const need = leastInteraction(s.fy, geo.L, sag / b.Mrd);
    rows.add('degree', 'Composite action', 'L.2.3.1.1.2', 'ηi = ΣQRd/Fhd ≥ cp·cr²·η0 ≥ 0,4·cr', need, b.eta, '', [inp('ΣQRd', b.sumQ, 'kN'), inp('n', spec.studs.count), inp('Le', geo.L, 'm')]);
    const thin = 2.5 * m.sec.tf, d = spec.studs.d * 1e3;
    if (d > thin && !(spec.deck && d > 19)) rows.hold('studSize', 'Stud diameter', 'L.4.4.1', `Ø = ${d.toFixed(0)} mm > 2,5·tf = ${thin.toFixed(1)} mm`, 'notVerified');
    else rows.add('studSize', 'Stud diameter', spec.deck ? 'L.2.6.1' : 'L.4.4.1', spec.deck ? 'Ø ≤ min(2,5·tf; 19 mm)' : 'Ø ≤ 2,5·tf', d, spec.deck ? Math.min(thin, 19) : thin, 'mm', []);
  }
  if (spec.asT === undefined) rows.hold('slabShear', 'Longitudinal shear in the slab', 'L.1.3.4', 'As/s', 'notVerified');
  else {
    const v = slabShear(b, spec, s.b, geo.L / 2, spec.asT, 500);
    rows.add('slabShear', 'Longitudinal shear in the slab', 'L.1.3.4', 'νSd ≤ νRd = 0,6·(Acv/s)·fctk,inf/γc + (As/s)·fsd ≤ 0,2·(Acv/s)·ηc·fcd', v.v, v.vrd, 'kN/m', [inp('As/s', spec.asT * 1e4, 'cm²/m'), inp('Lm', geo.L / 2, 'm')]);
    const least = spec.deck?.ribs === 'perpendicular' ? 0.001 : 0.002;
    rows.add('slabRebar', 'Minimum transverse reinforcement of the slab', 'L.1.3.6', `As/s ≥ ${least === 0.001 ? '0,001' : '0,002'}·tc`, least * spec.tc * 1e4, spec.asT * 1e4, 'cm²/m', []);
  }
  return rows.list();
}

function columnRows(s: SteelShape, spec: ColumnSpec, geo: NbrCompositeGeometry, demands: readonly NbrCompositeDemand[]): CheckRow[] {
  const rows = new Rows(), wrong = spec.kind === 'encased' ? s.kind !== 'I' || !s.tf || !s.tw : s.kind === 'I' || !s.t;
  const m = wrong ? null : steelMember(s, geo);
  if (!m) { rows.hold('compression', 'Compression', 'M.1.1.2', spec.kind === 'encased' ? 'I' : 'RHS; CHS', 'unsupported'); return rows.list(); }
  const kl = { strong: (geo.kStrong ?? 1) * geo.L, weak: (geo.kWeak ?? 1) * geo.L }, st = columnStrength(s, spec, kl);
  const [h, b] = spec.kind === 'encased' ? [spec.h, spec.b] : [s.h, s.kind === 'CHS' ? s.h : s.b];
  if (h / b < 0.2 || h / b > 5) { rows.hold('compactness', 'Wall slenderness', 'M.1.3-g', '0,2 ≤ h/b ≤ 5', 'unsupported'); return rows.list(); }
  const walls = [st.wall, st.axes.strong.wall, st.axes.weak.wall], past = walls.find((w) => w.class === 'beyond');
  if (past) { rows.hold('compactness', 'Wall slenderness', 'M.1.4.3', `λ = ${past.lambda.toFixed(1)} > Tabela M.1`, 'unsupported'); return rows.list(); }

  rows.add('contribution', 'Steel contribution factor', 'M.1.3-d', '0,1 ≤ δ = Aa·fyd/Npl,Rd ≤ 0,9', st.delta < 0.5 ? 0.1 : st.delta, st.delta < 0.5 ? st.delta : 0.9, '', [inp('δ', st.delta)]);
  rows.add('slenderness', 'Reduced slenderness', 'M.1.3-e', 'λ0,m ≤ 2,0', Math.max(st.axes.strong.lambda0, st.axes.weak.lambda0), 2, '', []);
  if (spec.kind === 'encased') {
    const cover = 1e3 * Math.min((spec.h - s.h) / 2, (spec.b - s.b) / 2);
    rows.add('steelRatio', 'Minimum steel core', 'M.1.3-b', 'Aa ≥ 0,01·A', 0.01, st.steelShare, '', [inp('Aa/A', st.steelShare)]);
    rows.add('cover', 'Concrete cover of the shape', 'M.1.3-h', 'c ≥ max(40 mm; bf/6)', Math.max(40, s.b * 1e3 / 6), cover, 'mm', []);
    if (spec.rebar) rows.add('rebarMin', 'Minimum longitudinal reinforcement', 'M.1.3-f', 'As ≥ 0,004·Ac', 0.004, st.rebarShare, '', [inp('As/Ac', st.rebarShare)]);
    else rows.hold('rebarMin', 'Minimum longitudinal reinforcement', 'M.1.3-f', 'As ≥ 0,004·Ac', 'notVerified');
  }
  const steps = [`Np,Rd = ${st.NpRd.toFixed(0)} kN (${st.wall.class}, M.4)`, `αc = ${st.alphaC.toFixed(3)}, Ec = ${st.Ec.toFixed(0)} MPa (M.3.4)`, `λ0,lim = ${st.lambdaLim.toFixed(2)} (M.3.3)`];
  const about = (['strong', 'weak'] as const).reduce((a, x) => (st.axes[x].Nrd < st.axes[a].Nrd ? x : a), 'strong' as Axis);
  for (const dm of demands) {
    const nc = Math.max(0, -dm.n), nt = Math.max(0, dm.n), M = { strong: Math.abs(dm.mStrong), weak: Math.abs(dm.mWeak) }, gov = st.axes[about];
    if (nc > 0) rows.add('compression', 'Compression', 'M.3.1', 'NSd ≤ NRd = χ·Np,Rd', nc, st.Nrd, 'kN', [inp('Ne', gov.Ne, 'kN'), inp('λ0,m', gov.lambda0), inp('χ', gov.chi)], dm, steps);
    if (nt > 0) rows.add('tension', 'Tension', '5.2.2-a', 'NSd ≤ Aa·fyd + As·fsd', nt, st.Ntrd, 'kN', [], dm);
    const cap = (axis: Axis) => (nt > 0 ? Math.min(st.axes[axis].Mrd, st.axes[axis].steelM) : st.axes[axis].Mrd);
    const p = nc > 0 ? nc / st.Nrd : nt / st.Ntrd;
    const read = (extra: Partial<Record<Axis, number>>) => {
      const mx = (M.strong + (extra.strong ?? 0)) / cap('strong'), my = (M.weak + (extra.weak ?? 0)) / cap('weak');
      return p >= 0.2 ? p + 8 / 9 * (mx + my) : p / 2 + mx + my;
    };
    const creep = (axis: Axis) => creepMoment(spec.kind, st.axes[axis], st.lambdaLim, nc, M[axis], kl[axis]);
    const mcc = { strong: creep('strong'), weak: creep('weak') };
    if (M.strong + M.weak + mcc.strong + mcc.weak <= 0) continue;
    const u = Math.max(read({ strong: mcc.strong }), read({ weak: mcc.weak }));
    rows.add('interaction', 'Axial force and flexure', 'M.5.2', p >= 0.2 ? 'NSd/NRd + 8/9·(Mx/Mx,Rd + My/My,Rd) ≤ 1' : 'NSd/2NRd + (Mx/Mx,Rd + My/My,Rd) ≤ 1', u, 1, '',
      [inp('NSd/NRd', p), inp('Mx,Rd', cap('strong'), 'kN·m'), inp('My,Rd', cap('weak'), 'kN·m'), inp('Mcc,x', mcc.strong, 'kN·m'), inp('Mcc,y', mcc.weak, 'kN·m')], dm);
  }
  shearRow(rows, m, 'M.5.1.2-a', demands);
  return rows.list();
}

export function nbrCompositeRows(s: SteelShape, spec: CompositeSpec, geo: NbrCompositeGeometry, demands: readonly NbrCompositeDemand[]): CheckRow[] {
  return spec.kind === 'beam' ? beamRows(s, spec, geo, demands) : columnRows(s, spec, geo, demands);
}
