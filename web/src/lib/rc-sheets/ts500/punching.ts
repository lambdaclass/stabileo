import { checkSlabJointPunching, jointPosition, withEverySide } from '../slab-punching';
import { criticalSection } from '../../engine/detailing/punching-shear';
import type { Fmt } from '../format';
import { edgeStep, uncoveredLabel, type PunchingContext, type PunchingDemand, type PunchingRow } from '../punching-row';
import { openingsTake } from '../opening-cut';
import { check, ratioOf, type CheckLine, type ComboTable, type StepGroup } from '../types';
import { toConfirm as U, ts500Mat } from './basis';

export const punchingGamma = (ex: number, ey: number, bx: number, by: number): number => 1 / (1 + 1.5 * (ex + ey) / Math.sqrt(bx * by));

export function punchingRow(d: PunchingDemand, c: PunchingContext, fmt: Fmt): PunchingRow {
  const t = ts500Mat({ fc: c.fc, fy: c.fy });
  const position = withEverySide(jointPosition(d.joint, d.adjoining, (d.thickness - c.cover - c.topBarDia / 1000) / 2));
  const r = checkSlabJointPunching({ panelId: d.key, joint: d.joint, position, thickness: d.thickness, cover: c.cover, topBarDiameterMm: c.topBarDia, fc: c.fc, fy: c.fy, qu: 0, staleAnalysis: false });
  const dd = d.thickness - c.cover - c.topBarDia / 1000;
  const geometryOk = position.position !== null && dd > 0 && d.joint.b > 0 && d.joint.h > 0;
  const crit = geometryOk ? criticalSection(d.joint.b, d.joint.h, dd, position.position!, 'rect', position.open) : null;
  const outline = crit ? { b: d.joint.b, h: d.joint.h, offset: dd / 2, rounded: false, position: position.position!, ...(position.open ? { open: position.open } : {}) } : null;
  const take = outline ? openingsTake(outline, d.joint.openings) : { kept: 1, alongB: 1, alongH: 1 }, up = crit ? crit.bo * take.kept : 0;
  const bx = d.joint.b + dd, by = d.joint.h + dd;
  const usable = r.contributions.filter(k => k.status !== 'UNSUPPORTED');
  const per = usable.map((k) => {
    const f = d.joint.forces.find((x) => x.combinationId === k.combinationId);
    const vpd = k.Vu, av = Math.abs(vpd);
    const my = take.alongB * Math.abs(f?.unbalancedMomentY ?? 0), mx = take.alongH * Math.abs(f?.unbalancedMomentX ?? 0);
    const ex = av > 1e-9 ? 0.4 * my / av : 0, ey = av > 1e-9 ? 0.4 * mx / av : 0;
    const veq = av + 0.6 * (mx + my) / Math.sqrt(bx * by);
    const gamma = veq > 1e-9 ? av / veq : 1;
    const vpr0 = t.fctd * up * dd * 1000;
    return { k, vpd, veq, gamma, ex, ey, vpr: gamma * vpr0, vpr0, u: ratioOf(veq, vpr0) };
  });
  const gov = per.reduce<(typeof per)[number] | undefined>((w, x) => (!w || x.u > w.u + 1e-12 || (Math.abs(x.u - w.u) <= 1e-12 && x.vpd > w.vpd) ? x : w), undefined);
  const unsupported = !crit || !gov || usable.length < r.contributions.length || r.unsupported.length > 0;
  const u = gov?.u ?? 0;
  const ok = !unsupported && u <= 1 + 1e-6;
  const verifications: CheckLine[] = [
    check(unsupported ? uncoveredLabel(position) : 'rcSheets.v.punching', ok, { clause: '8.3.1', demand: `Vpd + 0.6·(|Mx| + |My|)/√(bx·by) = ${fmt(gov?.veq ?? 0)} kN`, capacity: `fctd·up·d = ${fmt(gov?.vpr0 ?? 0)} kN`, ...(unsupported ? {} : { ratio: u }) }),
    ...(!unsupported && u > 1 + 1e-6 ? [check(U('rcSheets.v.punchingSteel'), u <= 1.5 + 1e-6, { clause: '8.3', demand: `${fmt(gov!.veq)} kN`, capacity: `1.5·fctd·up·d = ${fmt(1.5 * gov!.vpr0)} kN`, ratio: u / 1.5 })] : []),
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
      ...edgeStep(position.open, fmt),
      { label: 'rcSheets.ts500.s.basis', formula: 'fctd = 0.35·√fck/1.5', value: `${fmt(t.fctd, 3)} MPa` },
      ...(crit ? [{ label: 'rcSheets.s.punchPerimeter', formula: 'up (d/2) · d', value: `${fmt(crit.bo)} m${take.kept < 1 ? ` → ${fmt(up)} m` : ''} · ${fmt(dd * 100, 1)} cm` }] : []),
      ...(gov ? [
        { label: U('rcSheets.s.punchGamma'), formula: 'γ = 1/(1 + 1.5·(ex + ey)/√(bx·by)); e = 0.4·M/Vpd', value: `ex = ${fmt(gov.ex * 100, 1)} · ey = ${fmt(gov.ey * 100, 1)} cm → γ = ${fmt(gov.gamma, 3)}` },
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
    ...(crit && outline ? { figure: { ...outline, d: dd, bo: crit.bo, clause: '8.3.1', openBearingDeg: position.openBearingDeg } } : {}),
  };
}
