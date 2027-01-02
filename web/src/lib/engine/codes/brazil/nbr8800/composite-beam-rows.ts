/** The check rows of a composite beam by NBR 8800:2024 Annex L. */
import type { CheckRow } from '../../../../design-contract';
import { formHeight, type SteelShape } from '../../../design/materials/composite';
import { beamStrength, leastInteraction, slabShear, type BeamSpec, type BeamStrength } from './composite-beam';
import { E_STEEL } from './composite-column';
import { inp, Rows, shearRow, steelMember, type NbrCompositeDemand, type NbrCompositeGeometry } from './composite-rows';
import { elasticBeam, LONG_TERM_RATIO, slabStress, undersideStress, type StageMoment } from './composite-service';
import { flexureStrength } from './flexure';
import { GAMMA_A1 } from './section';

const SMALL_AXIAL = 0.05;
type Member = NonNullable<ReturnType<typeof steelMember>>;

const where = (m: StageMoment): NbrCompositeDemand => ({ n: 0, vStrong: 0, vWeak: 0, mStrong: 0, mWeak: 0, comboName: m.comboName, x: m.x });
const sagging = (list: readonly StageMoment[]) => list.filter((m) => m.before + m.after > 0);

/** L.2.3.2: the steel alone before the concrete hardens, and its underside in service through both stages. */
function stageRows(rows: Rows, s: SteelShape, spec: BeamSpec, geo: NbrCompositeGeometry, m: Member, b: BeamStrength): void {
  if (!spec.construction) rows.hold('construction', 'Construction stage', 'L.1.1.2-g', 'L.2.3.2', 'notVerified');
  if (!geo.stage) {
    rows.hold('serviceStress', 'Steel stress in service', 'L.1.2.3', 'σ ≤ fy', 'notVerified');
    if (spec.construction === 'unshored') rows.hold('stageSteel', 'Steel beam before the concrete hardens', 'L.2.3.2-a', 'MGa,Sd ≤ MRd', 'notVerified');
    return;
  }
  const long = elasticBeam(s, spec, b, LONG_TERM_RATIO), Wa = 2 * s.iy / s.h;
  for (const x of sagging(geo.stage.service)) {
    rows.add('serviceStress', 'Steel stress in service', spec.construction === 'unshored' ? 'L.2.3.2-b' : 'L.1.2.3', 'MGa,S/Wa + ML,S/Wef ≤ fy', undersideStress(s, long, x), s.fy, 'MPa',
      [inp('MGa,S', x.before, 'kN·m'), inp('ML,S', x.after, 'kN·m'), inp('Wa', Wa * 1e6, 'cm³'), inp('Wef', long.W * 1e6, 'cm³')], where(x), [`αE = 3·E/Ec = ${long.n.toFixed(1)}, Ief = ${(long.I * 1e8).toFixed(0)} cm⁴ (L.1.2.2)`]);
  }
  if (spec.construction !== 'unshored') return;
  if (!geo.stage.ultimate.some((x) => x.before !== 0)) { rows.hold('stageSteel', 'Steel beam before the concrete hardens', 'L.2.3.2-a', 'MGa,Sd ≤ MRd', 'notVerified'); return; }
  const held = spec.deck?.ribs === 'perpendicular' && geo.stage.ultimate.every((x) => x.before >= -1e-6);
  const p = held ? { ...m.p, Lb: 0 } : m.p, alone = flexureStrength(p, m.sec, 'strong', []);
  if ('refused' in alone) { rows.hold('stageSteel', 'Steel beam before the concrete hardens', alone.clause, 'MGa,Sd ≤ MRd', 'unsupported'); return; }
  for (const x of geo.stage.ultimate) {
    rows.add('stageSteel', 'Steel beam before the concrete hardens', `L.2.3.2-a, ${alone.clause}`, 'MGa,Sd ≤ MRd (steel)', Math.abs(x.before), alone.Mrd, 'kN·m', [inp('Lb', p.Lb ?? geo.Lb, 'm')], where(x));
  }
}

/** L.2.3.1.2 and L.2.3.2-c: webs past 3.76·√(E/fy) take the elastic stresses. */
function elasticRows(rows: Rows, s: SteelShape, spec: BeamSpec, b: BeamStrength, moments: readonly StageMoment[]): void {
  const long = elasticBeam(s, spec, b, LONG_TERM_RATIO), short = elasticBeam(s, spec, b), fyd = s.fy / GAMMA_A1;
  for (const x of sagging(moments)) {
    rows.add('beamPositive', 'Positive flexure, composite', spec.construction === 'unshored' ? 'L.2.3.2-c' : 'L.2.3.1.2', 'MGa,Sd/Wa + ML,Sd/Wef ≤ fyd', undersideStress(s, long, x), fyd, 'MPa',
      [inp('MGa,Sd', x.before, 'kN·m'), inp('ML,Sd', x.after, 'kN·m'), inp('Wef', long.W * 1e6, 'cm³'), inp('ηi', b.eta)], where(x));
    rows.add('slabStress', 'Slab stress', 'L.2.3.1.2', 'σcd ≤ 0,85·ηc·fcd', slabStress(short, x), 0.85 * b.fcd, 'MPa', [], where(x));
  }
}

/**
 * L.2.7-b beside precast concrete forms, and L.4.1 for studs whose length is stated. The head has to clear the
 * bars that lie on the form, whose place is not read: a stud less than its diameter over the form is left open.
 */
function studRows(rows: Rows, spec: BeamSpec, studs: NonNullable<BeamSpec['studs']>, bf: number): void {
  const d = studs.d * 1e3, tp = spec.deck ? 0 : (spec.precast?.h ?? 0) * 1e3, hcs = studs.h === undefined ? undefined : studs.h * 1e3;
  if (tp > 0) {
    rows.add('precastFlange', 'Flange width beside the precast form', 'L.2.7-b', 'bf ≥ max(tp + Ø + 40 mm; 140 mm)', Math.max(tp + d + 40, 140), bf * 1e3, 'mm', [inp('tp', tp, 'mm'), inp('Ø', d, 'mm')]);
    if (hcs === undefined || hcs > tp && hcs < tp + d) rows.hold('precastStud', 'Stud above the precast form', 'L.2.7-b', 'hcs > tp', 'notVerified');
    else rows.above('precastStud', 'Stud above the precast form', 'L.2.7-b', 'hcs > tp', tp, hcs, 'mm');
  }
  if (hcs === undefined) return;
  rows.add('studLength', 'Stud length', 'L.4.1', 'hcs ≥ 4·Ø', 4 * d, hcs, 'mm', []);
  const top = (formHeight(spec) + spec.tc) * 1e3;
  rows.add('studLength', 'Stud length', 'L.4.1', 'hcs + 10 mm ≤ tp + tc', hcs + 10, top, 'mm', []);
}

export function beamRows(s: SteelShape, spec: BeamSpec, geo: NbrCompositeGeometry, demands: readonly NbrCompositeDemand[]): CheckRow[] {
  const rows = new Rows(), m = s.kind === 'I' && s.tf && s.tw ? steelMember(s, geo) : null;
  if (!m) { rows.hold('beamShape', 'Composite beam', 'L.1.1', 'I', 'unsupported'); return rows.list(); }
  const web = m.sec.h / m.sec.tw, root = Math.sqrt(E_STEEL / s.fy), elastic = web > 3.76 * root;
  if (web > 5.7 * root) { rows.hold('beamShape', 'Composite beam', 'L.2.3.1.2', `h/tw = ${web.toFixed(1)} > 5,70·√(E/fy) = ${(5.7 * root).toFixed(1)}`, 'unsupported'); return rows.list(); }
  if (spec.deck && (spec.deck.hF > 0.075 || spec.tc < 0.05)) { rows.hold('beamShape', 'Composite beam', 'L.2.6.1', 'hF ≤ 75 mm; tc ≥ 50 mm', 'unsupported'); return rows.list(); }
  if (!spec.deck && (spec.precast?.h ?? 0) > 0.075) { rows.hold('beamShape', 'Composite beam', 'L.2.7-a', 'tp ≤ 75 mm', 'unsupported'); return rows.list(); }
  const b = beamStrength(s, spec), sag = Math.max(0, ...demands.map((d) => d.mStrong));
  const steps = [
    `fyd = ${(s.fy / GAMMA_A1).toFixed(1)} MPa, ηc·fcd = ${b.fcd.toFixed(2)} MPa`, `Fhd = min(Aa·fyd; 0,85·ηc·fcd·b·tc) = ${b.Fhd.toFixed(0)} kN`,
    ...(spec.studs ? [`QRd = ${b.Qrd.toFixed(1)} kN (L.4.2.1), ηi = ${b.eta.toFixed(2)}`] : ['ηi = 1']), `a = ${(b.a * 100).toFixed(1)} cm`,
  ];
  const hog = flexureStrength(m.p, m.sec, 'strong', []);
  for (const dm of demands) {
    if (dm.mStrong > 0 && !elastic) rows.add('beamPositive', 'Positive flexure, composite', 'L.2.3.1.1.1', 'MSd ≤ MRd (γa1 = 1,10; γc = 1,40)', dm.mStrong, b.Mrd, 'kN·m', [inp('b', spec.bEff, 'm'), inp('tc', spec.tc * 100, 'cm'), inp('fck', spec.fc, 'MPa'), inp('ηi', b.eta)], dm, steps);
    if (dm.mStrong < 0) {
      if ('refused' in hog) rows.hold('beamNegative', 'Negative flexure, steel section', hog.clause, 'MSd ≤ MRd', 'unsupported');
      else rows.add('beamNegative', 'Negative flexure, steel section', `L.2.4, ${hog.clause}`, 'MSd ≤ MRd (steel)', -dm.mStrong, hog.Mrd, 'kN·m', [inp('Lb', geo.Lb, 'm')], dm);
    }
    if (Math.abs(dm.n) > SMALL_AXIAL * s.a * s.fy * 1e3 / GAMMA_A1) rows.hold('interaction', 'Axial force and flexure', '5.5.1', `N = ${dm.n.toFixed(0)} kN`, 'unsupported');
  }
  if (elastic && spec.construction === 'unshored' && !geo.stage) rows.hold('beamPositive', 'Positive flexure, composite', 'L.2.3.2-c', 'MGa,Sd/Wa + ML,Sd/Wef ≤ fyd', 'notVerified');
  else if (elastic) elasticRows(rows, s, spec, b, geo.stage?.ultimate ?? demands.map((d) => ({ comboName: d.comboName, x: d.x, before: 0, after: d.mStrong })));
  stageRows(rows, s, spec, geo, m, b);
  shearRow(rows, m, 'L.3.1', demands);
  if (spec.studs) {
    const Mrd = elastic ? elasticBeam(s, spec, b, LONG_TERM_RATIO).W * s.fy / GAMMA_A1 * 1e3 : b.Mrd;
    rows.add('degree', 'Composite action', 'L.2.3.1.1.2', 'ηi = ΣQRd/Fhd ≥ cp·cr²·η0 ≥ 0,4·cr', leastInteraction(s.fy, geo.L, sag / Mrd), b.eta, '', [inp('ΣQRd', b.sumQ, 'kN'), inp('n', spec.studs.count), inp('Le', geo.L, 'm')]);
    const thin = 2.5 * m.sec.tf, d = spec.studs.d * 1e3;
    if (d > thin && !(spec.deck && d > 19)) rows.hold('studSize', 'Stud diameter', 'L.4.4.1', `Ø = ${d.toFixed(0)} mm > 2,5·tf = ${thin.toFixed(1)} mm`, 'notVerified');
    else rows.add('studSize', 'Stud diameter', spec.deck ? 'L.2.6.1' : 'L.4.4.1', spec.deck ? 'Ø ≤ min(2,5·tf; 19 mm)' : 'Ø ≤ 2,5·tf', d, spec.deck ? Math.min(thin, 19) : thin, 'mm', []);
    studRows(rows, spec, spec.studs, s.b);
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
