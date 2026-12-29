/** The check rows of a composite member by NBR 8800:2024: beams by Annex L, columns by Annex M. */
import type { CheckRow } from '../../../../design-contract';
import type { CompositeSpec, SteelShape } from '../../../design/materials/composite';
import { beamRows } from './composite-beam-rows';
import { columnStrength, creepMoment } from './composite-column';
import { inp, Rows, shearRow, steelMember, type NbrCompositeDemand, type NbrCompositeGeometry } from './composite-rows';
import type { Axis, ColumnSpec } from './composite-section';

export { NBR8800_COMPOSITE, type NbrCompositeDemand, type NbrCompositeGeometry, type NbrStageMoments } from './composite-rows';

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
