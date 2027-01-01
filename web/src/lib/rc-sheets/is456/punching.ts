import { checkSlabJointPunching, jointPosition } from '../slab-punching';
import type { Fmt } from '../format';
import { edgeStep, uncoveredLabel, type PunchingContext, type PunchingDemand, type PunchingRow } from '../punching-row';
import { check, ratioOf, type CheckLine, type ComboTable, type StepGroup } from '../types';

/**
 * 31.6: the critical section d/2 from the column (31.6.1), the shear stress with the share
 * α = 1 − 1/(1 + ⅔·√(a1/b1)) of the unbalanced moment (31.6.2.2) as the slab–joint check reads it,
 * against ks·τc, ks = 0.5 + βc ≤ 1 and τc = 0.25·√fck (31.6.3.1); with shear reinforcement at most
 * 1.5·ks·τc (31.6.3.2), which the sheets do not design.
 */
export function punchingRow(d: PunchingDemand, c: PunchingContext, fmt: Fmt): PunchingRow {
  const position = jointPosition(d.joint, d.adjoining, (d.thickness - c.cover - c.topBarDia / 1000) / 2);
  const r = checkSlabJointPunching({ panelId: d.key, joint: d.joint, position, thickness: d.thickness, cover: c.cover, topBarDiameterMm: c.topBarDia, fc: c.fc, qu: 0, staleAnalysis: false });
  const dd = d.thickness - c.cover - c.topBarDia / 1000;
  const per = r.perimeter;
  const area = per ? per.bo * per.d * 1000 : 0;
  const betaC = Math.min(d.joint.b, d.joint.h) / Math.max(d.joint.b, d.joint.h, 1e-9);
  const ks = Math.min(1, 0.5 + betaC);
  const tauC = 0.25 * Math.sqrt(c.fc);
  const allowed = ks * tauC;
  const usable = r.contributions.filter(k => k.status !== 'UNSUPPORTED');
  const stressOf = (u: number) => (area > 0 ? u * r.phiVc / area : 0);
  const rows = usable.map((k) => ({ k, tau: stressOf(k.utilization), u: ratioOf(stressOf(k.utilization), allowed) }));
  const gov = rows.reduce<(typeof rows)[number] | undefined>((w, x) => (!w || x.u > w.u + 1e-12 ? x : w), undefined);
  const unsupported = !per || !gov || !(dd > 0) || usable.length < r.contributions.length || r.unsupported.length > 0;
  const u = gov?.u ?? 0;
  const ok = !unsupported && u <= 1 + 1e-6;
  const verifications: CheckLine[] = [
    check(unsupported ? uncoveredLabel(position) : 'rcSheets.v.punching', ok, { clause: '31.6.3.1', demand: `τv = ${fmt(gov?.tau ?? 0, 3)} MPa`, capacity: `ks·0.25·√fck = ${fmt(allowed, 3)} MPa`, ...(unsupported ? {} : { ratio: u }) }),
    ...(!unsupported && u > 1 + 1e-6 ? [check('rcSheets.is456.v.punchingSteel', u <= 1.5 + 1e-6, { clause: '31.6.3.2', demand: `${fmt(gov!.tau, 3)} MPa`, capacity: `1.5·ks·τc = ${fmt(1.5 * allowed, 3)} MPa`, ratio: u / 1.5 })] : []),
  ];
  const combos: ComboTable = {
    headers: ['ΔN', 'Mu', 'Vu'],
    rows: rows.map((x) => ({ combo: x.k.combinationName, values: [fmt(x.k.axialStep, 1), fmt(x.k.unbalancedMoment, 1), fmt(x.k.Vu, 1)], ratio: x.u, ok: x.u <= 1 + 1e-6 })),
  };
  const steps: StepGroup[] = [{
    title: 'rcSheets.g.punching',
    steps: [
      position.position ? { label: `rcSheets.punchPos.${position.position}`, formula: '', value: `${fmt(position.coverageDeg, 0)}°` } : { label: 'rcSheets.s.punchPosition', formula: '', value: '—' },
      { label: 'rcSheets.s.punchSection', formula: 'c1 × c2 · D', value: `${fmt(d.joint.b * 100, 0)} × ${fmt(d.joint.h * 100, 0)} cm · ${fmt(d.thickness * 100, 0)} cm` },
      ...edgeStep(position.open, fmt),
      ...(per ? [{ label: 'rcSheets.s.punchPerimeter', formula: 'b0 (d/2, 31.6.1) · d', value: `${fmt(per.bo)} m · ${fmt(per.d * 100, 1)} cm` }] : []),
      { label: 'rcSheets.is456.s.punchAllowed', formula: 'ks = 0.5 + βc ≤ 1; τc = 0.25·√fck (31.6.3.1)', value: `βc = ${fmt(betaC, 2)} → ks = ${fmt(ks, 2)}; ${fmt(allowed, 3)} MPa` },
      { label: 'rcSheets.is456.s.punchStress', formula: 'τv = Vu/(b0·d) + α·Mu·c/J; α = 1 − 1/(1 + ⅔·√(a1/b1)) (31.6.2)', value: `${fmt(gov?.tau ?? 0, 3)} MPa (${gov?.k.combinationName ?? ''})`, ok },
      { label: 'rcSheets.s.punchScope', value: '' },
    ],
  }];
  return {
    family: 'punching', key: d.key, name: d.name, level: d.level, demand: d, position: position.position ?? '—',
    vu: gov?.k.Vu ?? 0, phiVc: allowed * area, utilization: u, verifications, combos,
    status: unsupported ? 'none' : ok ? 'ok' : 'fail', steps, isAdopted: true,
    ...(per && position.position ? { figure: { b: d.joint.b, h: d.joint.h, d: per.d, offset: per.d / 2, rounded: false, bo: per.bo, clause: '31.6.1', position: position.position, openBearingDeg: position.openBearingDeg, ...(position.open ? { open: position.open } : {}) } } : {}),
  };
}
