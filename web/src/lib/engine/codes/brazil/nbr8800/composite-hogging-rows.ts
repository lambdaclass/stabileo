/** The check rows of a composite beam over its supports by NBR 8800:2024, L.2.4, L.2.5, L.5 and Annex O. */
import type { SteelShape } from '../../../design/materials/composite';
import { slabShearStrength, studStrength, type BeamSpec, type BeamStrength } from './composite-beam';
import { crackedSection, crackWidth, distortional, flangeLimit, FYS, hoggingMoment, leastBars, nominalHogging, webLimit } from './composite-hogging';
import { compositeJoint, neededRotation } from './composite-joint';
import { inp, type NbrCompositeDemand, type NbrCompositeGeometry, type Rows } from './composite-rows';

/** Table L.4 for classes II and III. */
const CRACK_LIMIT = 0.3;
/** The share of the span that hogs, O.2.4.1. */
const HOGGING_LENGTH = 0.15;

function jointRows(rows: Rows, s: SteelShape, spec: BeamSpec, geo: NbrCompositeGeometry, full: BeamStrength, worst: NbrCompositeDemand | undefined): void {
  const j = spec.hogging!.joint!, joint = compositeJoint(s, spec, geo.L);
  if (!joint) { rows.hold('jointMoment', 'Composite joint', 'O.1.3', 'fy ≤ 350 MPa; Ø ≥ 12,5 mm; O.2.4.1', 'unsupported'); return; }
  const mrad = (v: number) => (v * 1e3).toFixed(1);
  rows.add('jointMoment', 'Composite joint, moment', 'O.3.2', 'MSd ≤ MRd = fsd·Asℓ·(d + y)', worst ? -worst.mStrong : 0, joint.M, 'kN·m', [inp('Si', joint.S, 'kN·m/rad'), inp('Asℓ', spec.hogging!.as * 1e4, 'cm²')], worst,
    [`ks = ${(joint.ks / 1e3).toFixed(0)} kN/mm, kcs = ${(joint.kcs / 1e3).toFixed(0)} kN/mm, ki = ${Number.isFinite(joint.ki) ? `${(joint.ki / 1e3).toFixed(0)} kN/mm` : '∞'}`, `Si = (d + y)²/(1/ks + 1/kcs + 1/ki) = ${joint.S.toFixed(0)} kN·m/rad (O.3.1)`]);
  rows.add('jointLower', 'Composite joint, lower flange', joint.clause, 'Fs,Rd ≤ Fi,Rd', joint.Fs, joint.Fi, 'kN', []);
  rows.add('jointShare', 'Composite joint, least moment', 'O.4', 'MRd,joint ≥ 0,30·MRd', 0.3 * full.Mrd, joint.M, 'kN·m', []);
  if (j.kind === 'seat') rows.hold('jointSeatShear', 'Composite joint, shear in the seat', 'O.2.5.2.3.2', 'VSd + Fi,Sd', 'notVerified');
  const deep = s.h + (spec.deck?.hF ?? 0) + spec.tc, need = neededRotation(j, s.fy, geo.L / deep, spec.construction === 'shored');
  if (!spec.construction || need === null) { rows.hold('jointRotation', 'Composite joint, rotation', 'O.4', 'θnec ≤ θu', spec.construction ? 'unsupported' : 'notVerified'); return; }
  const have = joint.rotation * (spec.construction === 'unshored' ? 1.1 : 1);
  rows.add('jointRotation', 'Composite joint, rotation', 'O.4', 'θnec ≤ θu', need * 1e3, have * 1e3, 'mrad', [inp('L/dt', geo.L / deep), inp('βvm', j.betaVm), inp('yLNP', joint.yLNP, 'm')], undefined, [`θu = ${mrad(joint.rotation)} mrad (O.3.3)`]);
}

/** False when the shape is outside L.2.4.1.1 and the steel has to take the negative moment alone. */
export function hoggingRows(rows: Rows, s: SteelShape, spec: BeamSpec, geo: NbrCompositeGeometry, full: BeamStrength, demands: readonly NbrCompositeDemand[]): boolean {
  const h = spec.hogging;
  if (!h || !s.tf || !s.tw) return false;
  const hog = hoggingMoment(s, h), sound = s.b / 2 / s.tf <= flangeLimit(s.fy) && hog.web <= webLimit(s.fy) && s.tf / s.tw <= 3.5;
  if (!sound) {
    rows.hold('hoggingSection', 'Section over the support', 'L.2.4.1.1', `b/t = ${(s.b / 2 / s.tf).toFixed(1)} ≤ ${flangeLimit(s.fy).toFixed(1)}; hp/tw = ${hog.web.toFixed(1)} ≤ ${webLimit(s.fy).toFixed(1)}; tf/tw ≤ 3,5`, 'unsupported');
    return false;
  }
  const buckling = distortional(s), nominal = nominalHogging(s, h).M;
  let worst: NbrCompositeDemand | undefined;
  for (const dm of demands) {
    if (dm.mStrong >= 0) continue;
    if (!worst || dm.mStrong < worst.mStrong) worst = dm;
    rows.add('beamNegativeBars', 'Negative flexure', 'L.2.4.1.3', 'MSd ≤ MRd', -dm.mStrong, hog.M, 'kN·m', [inp('Asℓ', h.as * 1e4, 'cm²'), inp('Tds', hog.T, 'kN')], dm, [`yLNP = ${(hog.pna * 100).toFixed(1)} cm, hp/tw = ${hog.web.toFixed(1)}`]);
    rows.add('distortional', 'Lateral-distortional buckling', 'L.2.5.7', 'MSd ≤ χdist·MRd', -dm.mStrong, buckling.chi * hog.M, 'kN·m', [inp('λdist', buckling.lambda), inp('χdist', buckling.chi), inp('MRk', nominal, 'kN·m'), inp('Cdist', 1)], dm);
  }
  if (spec.studs) rows.add('hoggingStuds', 'Studs over the support', 'L.2.4.2', 'Tds ≤ ΣQRd', hog.T, h.studs * studStrength(spec.studs, spec.fc, spec.deck), 'kN', [inp('n', h.studs)]);
  else rows.hold('hoggingStuds', 'Studs over the support', 'L.2.4.2', 'Tds ≤ ΣQRd', 'notVerified');
  if (spec.asT !== undefined) rows.add('hoggingShear', 'Longitudinal shear over the support', 'L.1.3.4', 'νSd = Tds/Lm ≤ νRd', hog.T / (HOGGING_LENGTH * geo.L), slabShearStrength(spec, full.fcd, spec.asT, FYS), 'kN/m', [inp('Lm', HOGGING_LENGTH * geo.L, 'm')]);

  const wk = h.wk ?? CRACK_LIMIT, least = leastBars(s, spec, h, wk);
  if (h.d > 0.02) rows.hold('leastBars', 'Least bars over the support', 'L.5.2.4', 'Ø ≤ 20 mm', 'notVerified');
  else rows.add('leastBars', 'Least bars over the support', 'L.5.2.1', 'As ≥ k·ks·kc·fct,ef·Act/σst', least.as * 1e4, h.as * 1e4, 'cm²', [inp('kc', least.kc), inp('σst', least.sigma, 'MPa'), inp('wk', wk, 'mm')]);
  if (!geo.stage) rows.hold('crackWidth', 'Crack width over the support', 'L.5.3.1', 'w ≤ wk', 'notVerified');
  else {
    const c = crackedSection(s, h), Wa = 2 * s.iy / s.h;
    for (const x of geo.stage.service.filter((q) => q.before + q.after < 0)) {
      const at: NbrCompositeDemand = { n: 0, vStrong: 0, vWeak: 0, mStrong: 0, mWeak: 0, comboName: x.comboName, x: x.x }, bar = Math.max(0, -x.after) / c.Wbar / 1e3;
      rows.add('crackWidth', 'Crack width over the support', 'L.5.3.1', 'w ≤ wk', crackWidth(spec, h, bar), wk, 'mm', [inp('σsi', bar, 'MPa')], at);
      rows.add('barService', 'Bar stress in service', 'L.1.2.3', 'σs ≤ fys', bar, FYS, 'MPa', [inp('I', c.I * 1e8, 'cm⁴')], at);
      rows.add('serviceStress', 'Steel stress in service', 'L.1.2.3', 'MGa,S/Wa + ML,S/W ≤ fy', Math.max(0, -x.before / Wa - x.after / c.Wbottom) / 1e3, s.fy, 'MPa', [inp('W', c.Wbottom * 1e6, 'cm³')], at);
    }
  }
  if (h.joint) jointRows(rows, s, spec, geo, full, worst);
  return true;
}
