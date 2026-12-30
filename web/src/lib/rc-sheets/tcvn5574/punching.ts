import { checkSlabJointPunching, slabJointPosition } from '../slab-punching';
import type { Fmt } from '../format';
import type { PunchingContext, PunchingDemand, PunchingRow } from '../punching-row';
import { check, type CheckLine, type ComboTable, type StepGroup } from '../types';
import { tcvnMat } from './basis';
import { columnContour, punchingRatio, type Contour } from './punching-geometry';

const near = (deg: number, axis: number) => Math.abs(((deg - axis + 270) % 180) - 90) <= 15;

/** The contours a column may have: one where the free edge runs along an axis of the column, both where it does not. */
function contours(position: 'interior' | 'edge' | 'corner', bearing: number | null, bx: number, by: number, h0: number): Contour[] {
  const at = (x: boolean, y: boolean) => columnContour(bx, by, h0, x, y);
  if (position === 'interior') return [at(false, false)];
  if (position === 'corner') return [at(true, true)];
  if (bearing !== null && near(bearing, 0)) return [at(true, false)];
  if (bearing !== null && near(bearing, 90)) return [at(false, true)];
  return [at(true, false), at(false, true)];
}

/**
 * 8.1.6: F/(Rbt·u·h0) + min(ΣMi/(Rbt·Wb,i·h0); 0.5·F/Fb) ≤ 1 on the contour h0/2 from the column, half of the
 * moment the slab hands to the columns on it; with stirrups the concrete's share may at most double.
 */
export function punchingRow(d: PunchingDemand, c: PunchingContext, fmt: Fmt): PunchingRow {
  const t = tcvnMat({ fc: c.fc, fy: c.fy });
  const position = slabJointPosition(d.joint.nodeId, d.adjoining);
  const r = checkSlabJointPunching({ panelId: d.key, joint: d.joint, position, thickness: d.thickness, cover: c.cover, topBarDiameterMm: c.topBarDia, fc: c.fc, qu: 0, staleAnalysis: false });
  const h0 = d.thickness - c.cover - c.topBarDia / 1000, { b: bx, h: by } = d.joint;
  const cs = position.position && h0 > 0 && bx > 0 && by > 0 ? contours(position.position, position.openBearingDeg, bx, by, h0) : [];
  const usable = r.contributions.filter((k) => k.status !== 'UNSUPPORTED');
  const per = cs.length ? usable.map((k) => {
    const f = d.joint.forces.find((x) => x.combinationId === k.combinationId);
    return cs.map((contour) => ({ k, contour, ...punchingRatio(contour, t.rbt, h0, Math.abs(k.Vu), (f?.unbalancedMomentX ?? 0) / 2, (f?.unbalancedMomentY ?? 0) / 2) })).reduce((w, x) => (x.ratio > w.ratio ? x : w));
  }) : [];
  const gov = per.reduce<(typeof per)[number] | undefined>((w, x) => (!w || x.ratio > w.ratio + 1e-12 ? x : w), undefined);
  const unsupported = !gov || usable.length < r.contributions.length || r.unsupported.length > 0;
  const u = gov?.ratio ?? 0, ok = !unsupported && u <= 1 + 1e-6;
  const fb = gov ? t.rbt * 1000 * gov.contour.u * h0 : 0;
  const verifications: CheckLine[] = [
    check(unsupported ? 'rcSheets.v.punchingUnsupported' : 'rcSheets.v.punching', ok, { clause: '8.1.6', demand: `F = ${fmt(Math.abs(gov?.k.Vu ?? 0))} kN`, capacity: `Rbt·u·h0 = ${fmt(fb)} kN`, ...(unsupported ? {} : { ratio: u }) }),
    ...(!unsupported && !ok ? [check('rcSheets.is456.v.punchingSteel', u <= 2 + 1e-6, { clause: '8.1.6', demand: fmt(u, 3), capacity: '≤ 2', ratio: u / 2 })] : []),
  ];
  const combos: ComboTable = {
    headers: ['ΔN', 'Mloc', 'F'],
    rows: per.map((x) => ({ combo: x.k.combinationName, values: [fmt(x.k.axialStep, 1), fmt(x.k.unbalancedMoment, 1), fmt(x.k.Vu, 1)], ratio: x.ratio, ok: x.ratio <= 1 + 1e-6 })),
  };
  const steps: StepGroup[] = [{
    title: 'rcSheets.g.punching',
    steps: [
      position.position ? { label: `rcSheets.punchPos.${position.position}`, formula: '', value: `${fmt(position.coverageDeg, 0)}°` } : { label: 'rcSheets.s.punchPosition', formula: '', value: '—' },
      { label: 'rcSheets.s.punchSection', formula: 'a × b · h', value: `${fmt(bx * 100, 0)} × ${fmt(by * 100, 0)} cm · ${fmt(d.thickness * 100, 0)} cm` },
      { label: 'rcSheets.nbr6118.s.basis', formula: 'γb1·Rbt', value: `${fmt(t.rbt, 3)} MPa` },
      ...(gov ? [
        { label: 'rcSheets.s.punchPerimeter', formula: 'u (h0/2) · h0', value: `${fmt(gov.contour.u)} m · ${fmt(h0 * 100, 1)} cm` },
        ...(Math.abs(gov.contour.ex) + Math.abs(gov.contour.ey) > 1e-6 ? [{ label: 'rcSheets.tcvn5574.s.punchOffset', formula: 'F·e0', value: `ex = ${fmt(gov.contour.ex * 100, 1)} · ey = ${fmt(gov.contour.ey * 100, 1)} cm` }] : []),
        { label: 'rcSheets.tcvn5574.s.punchForce', formula: 'F/(Rbt·u·h0)', value: `${fmt(gov.force, 3)} (${gov.k.combinationName})` },
        { label: 'rcSheets.tcvn5574.s.punchMoment', formula: 'Σ (Mloc/2 + F·e0)/(Rbt·Wb·h0) ≤ 0.5·F/Fb', value: `${fmt(gov.moments, 3)} → ${fmt(gov.ratio - gov.force, 3)}` },
        { label: 'rcSheets.v.punching', formula: '≤ 1', value: fmt(gov.ratio, 3), ok },
      ] : []),
      { label: 'rcSheets.s.punchScope', value: '' },
    ],
  }];
  return {
    family: 'punching', key: d.key, name: d.name, level: d.level, demand: d, position: position.position ?? '—',
    vu: gov?.k.Vu ?? 0, phiVc: u > 1e-12 ? Math.abs(gov!.k.Vu) / u : fb, utilization: u, verifications, combos,
    status: unsupported ? 'none' : ok ? 'ok' : 'fail', steps, isAdopted: true,
    ...(gov && position.position ? { figure: { b: bx, h: by, d: h0, offset: h0 / 2, rounded: false, bo: gov.contour.u, clause: '8.1.6', position: position.position, openBearingDeg: position.openBearingDeg } } : {}),
  };
}
