import type { Fmt } from '../format';
import { edgeStep, uncoveredLabel, type PunchingContext, type PunchingDemand, type PunchingRow } from '../punching-row';
import { alphaOver } from '../../engine/detailing/punching-shear';
import { checkSlabJointPunching, jointPosition } from '../slab-punching';
import { check, ratioOf, type CheckLine, type ComboTable, type StepGroup } from '../types';
import { rootFc, type Aci08Set } from './basis';

/** 11.11.2.1, MPa: the least of the three, with no size effect. */
export function vcPunching(fc: number, beta: number, alphaS: number, d: number, bo: number): number {
  return Math.min(0.17 * (1 + 2 / beta), 0.083 * (alphaS * d / bo + 2), 0.33) * rootFc(fc);
}

export const punchingRowForSet = (set: Aci08Set) => (d: PunchingDemand, c: PunchingContext, fmt: Fmt): PunchingRow => {
  const { ref } = set, position = jointPosition(d.joint, d.adjoining, (d.thickness - c.cover - c.topBarDia / 1000) / 2);
  const r = checkSlabJointPunching({ panelId: d.key, joint: d.joint, position, thickness: d.thickness, cover: c.cover, topBarDiameterMm: c.topBarDia, fc: c.fc, qu: 0, staleAnalysis: false });
  const per = r.perimeter, area = per ? per.bo * per.d * 1000 : 0;
  const beta = Math.max(d.joint.b, d.joint.h) / Math.max(Math.min(d.joint.b, d.joint.h), 1e-9), { alphaS, bo } = alphaOver(per?.bo ?? 1, position.position ?? 'corner', position.left);
  const phi = set.ntc?.phiPunching ?? set.phiShear, size = set.ntc && per ? Math.min(1, Math.sqrt(2 / (1 + 0.004 * per.d * 1000))) : 1;
  const allowed = per ? phi * size * vcPunching(c.fc, beta, alphaS, per.d, bo) : 0;
  const usable = r.contributions.filter((k) => k.status !== 'UNSUPPORTED');
  const rows = usable.map((k) => { const v = area > 0 ? k.utilization * r.phiVc / area : 0; return { k, v, u: ratioOf(v, allowed) }; });
  const gov = rows.reduce<(typeof rows)[number] | undefined>((w, x) => (!w || x.u > w.u + 1e-12 ? x : w), undefined);
  const unsupported = !per || !gov || !(per.d > 0) || usable.length < r.contributions.length || r.unsupported.length > 0;
  const u = gov?.u ?? 0, ok = !unsupported && u <= 1 + 1e-6;
  const verifications: CheckLine[] = [
    check(unsupported ? uncoveredLabel(position) : 'rcSheets.v.punching', ok, { clause: ref('11.11.2.1, 11.11.7'), demand: `vu = ${fmt(gov?.v ?? 0, 3)} MPa`, capacity: `φvc = ${fmt(allowed, 3)} MPa`, ...(unsupported ? {} : { ratio: u }) }),
  ];
  const combos: ComboTable = {
    headers: ['ΔN', 'Mu', 'Vu'],
    rows: rows.map((x) => ({ combo: x.k.combinationName, values: [x.k.axialStep, x.k.unbalancedMoment, x.k.Vu].map((v) => fmt(v, 1)), ratio: x.u, ok: x.u <= 1 + 1e-6 })),
  };
  const steps: StepGroup[] = [{
    title: 'rcSheets.g.punching',
    steps: [
      position.position ? { label: `rcSheets.punchPos.${position.position}`, formula: '', value: `${fmt(position.coverageDeg, 0)}°` } : { label: 'rcSheets.s.punchPosition', formula: '', value: '—' },
      { label: 'rcSheets.s.punchSection', formula: 'c1 × c2 · h', value: `${fmt(d.joint.b * 100, 0)} × ${fmt(d.joint.h * 100, 0)} cm · ${fmt(d.thickness * 100, 0)} cm` },
      ...edgeStep(position.open, fmt),
      ...(per ? [{ label: 'rcSheets.s.punchPerimeter', formula: `bo (d/2, ${ref('11.11.1.2')}) · d`, value: `${fmt(per.bo)} m · ${fmt(per.d * 100, 1)} cm` }] : []),
      { label: 'rcSheets.s.punchVc', formula: `φ${set.ntc ? '·λs' : ''}·min(0.17·(1 + 2/β); 0.083·(αs·d/bo + 2); 0.33)·√f'c${set.ntc ? '; φ = 0.65; λs = √(2/(1 + 0.004·d)) ≤ 1' : ''} (${ref('11.11.2.1')})`, value: `β = ${fmt(beta, 2)}; αs = ${alphaS};${set.ntc ? ` λs = ${fmt(size, 2)};` : ''} ${fmt(allowed, 3)} MPa` },
      { label: 'rcSheets.s.punchVu', formula: `vu = Vu/(bo·d) + γv·Mu·c/Jc (${ref('11.11.7.2')})`, value: `${fmt(gov?.v ?? 0, 3)} MPa (${gov?.k.combinationName ?? ''})`, ok },
      { label: 'rcSheets.s.punchScope', value: '' },
    ],
  }];
  return {
    family: 'punching', key: d.key, name: d.name, level: d.level, demand: d, position: position.position ?? '—',
    vu: gov?.k.Vu ?? 0, phiVc: allowed * area, utilization: u, verifications, combos,
    status: unsupported ? 'none' : ok ? 'ok' : 'fail', steps, isAdopted: true,
    ...(per && position.position ? { figure: { b: d.joint.b, h: d.joint.h, d: per.d, offset: per.d / 2, rounded: false, bo: per.bo, clause: ref('11.11.1.2'), position: position.position, openBearingDeg: position.openBearingDeg, ...(position.open ? { open: position.open } : {}) } } : {}),
  };
};
