import { checkSlabJointPunching, slabJointPosition } from '../slab-punching';
import { criticalPerimeter, type CriticalPerimeter } from './punching-perimeter';
import type { Fmt } from '../format';
import type { PunchingContext, PunchingDemand, PunchingRow } from '../punching-row';
import { check, ratioOf, type CheckLine, type ComboTable, type StepGroup } from '../types';
import { ts500Mat } from './basis';

/** 8.3.2: the least slab punching steel works in, m, and the most it adds to the concrete. */
const STEEL_SLAB = 0.25, STEEL_SHARE = 1.5;

export function punchingRow(d: PunchingDemand, c: PunchingContext, fmt: Fmt): PunchingRow {
  const t = ts500Mat({ fc: c.fc, fy: c.fy });
  const position = slabJointPosition(d.joint.nodeId, d.adjoining);
  const r = checkSlabJointPunching({ panelId: d.key, joint: d.joint, position, thickness: d.thickness, cover: c.cover, topBarDiameterMm: c.topBarDia, fc: c.fc, fy: c.fy, qu: 0, staleAnalysis: false });
  const dd = d.thickness - c.cover - c.topBarDia / 1000;
  const geometryOk = position.position !== null && dd > 0 && d.joint.b > 0 && d.joint.h > 0;
  const crit: CriticalPerimeter | null = geometryOk ? criticalPerimeter(d.joint, dd, position.position!, position.openBearingDeg) : null;
  const usable = r.contributions.filter(k => k.status !== 'UNSUPPORTED');
  const per = usable.map((k) => {
    const f = d.joint.forces.find((x) => x.combinationId === k.combinationId);
    const vpd = k.Vu, av = Math.abs(vpd);
    const my = Math.abs(f?.unbalancedMomentY ?? 0), mx = Math.abs(f?.unbalancedMomentX ?? 0);
    const ex = av > 1e-9 ? 0.4 * my / av : 0, ey = av > 1e-9 ? 0.4 * mx / av : 0;
    const veq = av + 0.4 * (crit?.share(my, mx) ?? 0);
    const gamma = veq > 1e-9 ? av / veq : 1;
    const vpr0 = crit ? t.fctd * crit.up * dd * 1000 : 0;
    return { k, vpd, veq, gamma, ex, ey, vpr: gamma * vpr0, vpr0, u: ratioOf(veq, vpr0) };
  });
  const gov = per.reduce<(typeof per)[number] | undefined>((w, x) => (!w || x.u > w.u + 1e-12 || (Math.abs(x.u - w.u) <= 1e-12 && x.vpd > w.vpd) ? x : w), undefined);
  const unsupported = !crit || !gov || usable.length < r.contributions.length || r.unsupported.length > 0;
  const u = gov?.u ?? 0;
  const ok = !unsupported && u <= 1 + 1e-6;
  const verifications: CheckLine[] = [
    check(unsupported ? 'rcSheets.v.punchingUnsupported' : 'rcSheets.v.punching', ok, { clause: '8.3.1', demand: `Vpd/γ = ${fmt(gov?.veq ?? 0)} kN`, capacity: `fctd·up·d = ${fmt(gov?.vpr0 ?? 0)} kN`, ...(unsupported ? {} : { ratio: u }) }),
    ...(!unsupported && u > 1 + 1e-6 ? [check('rcSheets.ts500.v.punchingSteel', u <= STEEL_SHARE + 1e-6 && d.thickness >= STEEL_SLAB - 1e-9, { clause: '8.3.2', demand: `${fmt(gov!.veq)} kN · h = ${fmt(d.thickness * 100, 0)} cm`, capacity: `1.5·fctd·up·d = ${fmt(STEEL_SHARE * gov!.vpr0)} kN · h ≥ 25 cm`, ratio: u / STEEL_SHARE })] : []),
  ];
  const combos: ComboTable = {
    headers: ['ΔN', 'Mu', 'Vpd'],
    rows: per.map((x) => ({ combo: x.k.combinationName, values: [fmt(x.k.axialStep, 1), fmt(x.k.unbalancedMoment, 1), fmt(x.vpd, 1)], ratio: x.u, ok: x.u <= 1 + 1e-6 })),
  };
  const steps: StepGroup[] = [{
    title: 'rcSheets.g.punching',
    steps: [
      position.position ? { label: `rcSheets.punchPos.${position.position}`, formula: '', value: `${fmt(position.coverageDeg, 0)}°` } : { label: 'rcSheets.s.punchPosition', formula: '', value: '—' },
      { label: 'rcSheets.s.punchSection', formula: 'c1 × c2 · h', value: `${fmt(d.joint.b * 100, 0)} × ${fmt(d.joint.h * 100, 0)} cm · ${fmt(d.thickness * 100, 0)} cm` },
      { label: 'rcSheets.ts500.s.basis', formula: 'fctd = 0.35·√fck/1.5', value: `${fmt(t.fctd, 3)} MPa` },
      ...(crit ? [{ label: 'rcSheets.s.punchPerimeter', formula: 'up (d/2) · d', value: `${fmt(crit.up)} m · ${fmt(dd * 100, 1)} cm` }] : []),
      ...(gov ? [
        { label: 'rcSheets.ts500.s.punchGamma', formula: `${crit!.gamma}; e = 0.4·M/Vpd`, value: `ex = ${fmt(gov.ex * 100, 1)} · ey = ${fmt(gov.ey * 100, 1)} cm → γ = ${fmt(gov.gamma, 3)}` },
        { label: 'rcSheets.ts500.s.punchVpr', formula: 'Vpr = γ·fctd·up·d', value: `${fmt(gov.vpr)} kN` },
      ] : []),
      { label: 'rcSheets.s.punchVu', formula: 'Vpd = ΔN − F (beams, nodal load)', value: `${fmt(gov?.vpd ?? 0)} kN (${gov?.k.combinationName ?? ''})`, ok },
      { label: 'rcSheets.s.punchScope', value: '' },
    ],
  }];
  return {
    family: 'punching', key: d.key, name: d.name, level: d.level, demand: d, position: position.position ?? '—',
    vu: gov?.vpd ?? 0, phiVc: gov?.vpr ?? 0, utilization: u, verifications, combos,
    status: unsupported ? 'none' : ok ? 'ok' : 'fail', steps, isAdopted: true,
    ...(crit && position.position ? { figure: { b: d.joint.b, h: d.joint.h, d: dd, offset: dd / 2, rounded: !!d.joint.round, bo: crit.up, clause: '8.3.1', position: position.position, openBearingDeg: position.openBearingDeg } } : {}),
  };
}
