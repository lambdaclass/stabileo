/** The bars over the supports and the joint of a composite beam, as the text fields of its editor and back. */
import type { CompositeJointSpec, HoggingSlab } from '../engine/design/materials/composite';

export const HOGGING_BLANK = {
  hAs: '', hD: '12.5', hY: '', hN: '', hWk: '0.3', jKind: '', jHa: '0.3', jBeta: '0.85', jLoad: 'uniform', jBolt: '20', jGrade: '8.8', jRows: '2', jPitch: '75', jT: '12.5', jB: '150', jFy: '250', jFu: '400',
};
type Fields = Record<string, string>;
const mm = (v: number) => String(Number((v * 1000).toFixed(6)));

export function hoggingFields(h: HoggingSlab | undefined): Fields {
  if (!h) return { ...HOGGING_BLANK };
  const j = h.joint;
  return {
    ...HOGGING_BLANK, hAs: String(Number((h.as * 1e4).toFixed(6))), hD: mm(h.d), hY: mm(h.y), hN: String(h.studs), hWk: String(h.wk ?? 0.3),
    ...(j ? { jKind: j.kind, jHa: String(j.ha), jBeta: String(j.betaVm), jLoad: j.loading } : {}),
    ...(j?.bolts ? { jBolt: mm(j.bolts.d), jGrade: j.bolts.grade, jRows: String(j.bolts.rows), jPitch: mm(j.bolts.s) } : {}),
    ...(j?.seat ? { jT: mm(j.seat.t), jB: mm(j.seat.b), jFy: String(j.seat.fy), jFu: String(j.seat.fu) } : {}),
  };
}

/** Nothing while the bars, their height or the studs are missing. */
export function hoggingOf(f: Fields): { hogging?: HoggingSlab } {
  const num = (k: string) => { const v = Number(String(f[k]).replace(',', '.')); return Number.isFinite(v) && v > 0 ? v : undefined; };
  const as = num('hAs'), d = num('hD'), y = num('hY'), studs = num('hN'), wk = num('hWk');
  if (!as || !d || !y || !studs) return {};
  const beta = num('jBeta'), rows = num('jRows'), bolt = num('jBolt'), pitch = num('jPitch'), t = num('jT'), b = num('jB'), fy = num('jFy'), fu = num('jFu');
  const joint: CompositeJointSpec | undefined = f.jKind && num('jHa') ? {
    kind: f.jKind as CompositeJointSpec['kind'], ha: num('jHa')!, betaVm: beta === 0.95 || beta === 0.9 ? beta : 0.85, loading: f.jLoad === 'thirds' ? 'thirds' : 'uniform',
    ...(f.jKind !== 'endPlate' && bolt && rows && pitch ? { bolts: { d: bolt / 1e3, grade: f.jGrade === '10.9' ? '10.9' as const : '8.8' as const, rows: Math.round(rows), s: pitch / 1e3 } } : {}),
    ...(f.jKind !== 'endPlate' && t && b && fy && fu ? { seat: { t: t / 1e3, b: b / 1e3, fy, fu } } : {}),
  } : undefined;
  return { hogging: { as: as / 1e4, d: d / 1e3, y: y / 1e3, studs: Math.round(studs), ...(wk ? { wk } : {}), ...(joint ? { joint } : {}) } };
}
