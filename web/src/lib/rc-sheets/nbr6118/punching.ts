import { checkSlabJointPunching, jointPosition, withEverySide } from '../slab-punching';
import type { Fmt } from '../format';
import { uncoveredLabel, type PunchingContext, type PunchingDemand, type PunchingRow } from '../punching-row';
import { openingsTake } from '../opening-cut';
import { check, ratioOf, type CheckLine, type ComboTable, type StepGroup } from '../types';
import { alphaV2, nbrMat } from './basis';

/** Tabela 19.2: K by C1/C2, C1 parallel to the eccentricity. */
export function kOf(ratio: number): number {
  const pts: ReadonlyArray<readonly [number, number]> = [[0.5, 0.45], [1, 0.6], [2, 0.7], [3, 0.8]];
  if (ratio <= 0.5) return 0.45;
  if (ratio >= 3) return 0.8;
  for (let i = 1; i < pts.length; i++) {
    const [r0, k0] = pts[i - 1]!, [r1, k1] = pts[i]!;
    if (ratio <= r1) return k0 + (k1 - k0) * (ratio - r0) / (r1 - r0);
  }
  return 0.8;
}

/** Wp of a rectangular interior column at C′ (19.5.2.2), m². */
export const wpOf = (c1: number, c2: number, d: number): number => c1 * c1 / 2 + c1 * c2 + 4 * c2 * d + 16 * d * d + 2 * Math.PI * d * c1;

/** ke = 1 + √(20/d), d in cm, ≤ 2 (19.5.3.2, 2023). */
export const keOf = (d: number): number => Math.min(2, 1 + Math.sqrt(20 / (d * 100)));

/**
 * 19.5 for an interior column: τSd = FSd/(u·d) + K·MSd/(Wp·d) on C′ at 2·d against τRd1 =
 * 0.13·ke·(100·ρ·fck)^⅓, which here gives the ρ = √(ρx·ρy) the top bars over the column need (at most
 * 2 %), and on C at the face against τRd2 = 0.27·αv·fcd. Edge and corner columns, with their reduced
 * contour u* and their own Wp1, are left unverified.
 */
export function punchingRow(d: PunchingDemand, c: PunchingContext, fmt: Fmt): PunchingRow {
  const t = nbrMat({ fc: c.fc, fy: c.fy });
  const position = withEverySide(jointPosition(d.joint, d.adjoining, 2 * (d.thickness - c.cover - c.topBarDia / 1000), true));
  const r = checkSlabJointPunching({ panelId: d.key, joint: d.joint, position, thickness: d.thickness, cover: c.cover, topBarDiameterMm: c.topBarDia, fc: c.fc, qu: 0, staleAnalysis: false });
  const dd = d.thickness - c.cover - c.topBarDia / 1000;
  const bx = d.joint.b, by = d.joint.h;
  const interior = position.position === 'interior';
  const whole = 2 * (bx + by) + 4 * Math.PI * dd, outline = { b: bx, h: by, offset: 2 * dd, rounded: true, position: 'interior' as const };
  const take = openingsTake(outline, interior && dd > 0 ? d.joint.openings : undefined), u = whole * take.kept, u0 = 2 * (bx + by);
  const ke = dd > 0 ? keOf(dd) : 0;
  const tauRd2 = 0.27 * alphaV2(t) * t.fcd;
  const usable = r.contributions.filter(k => k.status !== 'UNSUPPORTED');
  const per = usable.map((k) => {
    const f = d.joint.forces.find((x) => x.combinationId === k.combinationId);
    const mx = take.alongH * Math.abs(f?.unbalancedMomentX ?? 0), my = take.alongB * Math.abs(f?.unbalancedMomentY ?? 0);
    const fsd = Math.abs(k.Vu);
    const term = (m: number, c1: number, c2: number) => (m > 1e-9 ? kOf(c1 / c2) * m / (wpOf(c1, c2, dd) * dd) : 0);
    const tau = (fsd / (whole * dd) + term(mx, by, bx) + term(my, bx, by)) / (1000 * take.kept);
    const tau0 = (fsd / (u0 * dd) + (mx > 1e-9 ? kOf(by / bx) * mx / ((by * by / 2 + by * bx) * dd) : 0) + (my > 1e-9 ? kOf(bx / by) * my / ((bx * bx / 2 + bx * by) * dd) : 0)) / (1000 * take.kept);
    const rhoReq = ke > 0 ? (tau / (0.13 * ke)) ** 3 / (100 * t.fck) : Infinity;
    return { k, tau, tau0, rhoReq, u: Math.max(ratioOf(rhoReq, 0.02), ratioOf(tau0, tauRd2)) };
  });
  const gov = per.reduce<(typeof per)[number] | undefined>((w, x) => (!w || x.u > w.u + 1e-12 ? x : w), undefined);
  const unsupported = !interior || !gov || !(dd > 0) || usable.length < r.contributions.length || r.unsupported.length > 0;
  const rhoOk = !!gov && gov.rhoReq <= 0.02 + 1e-12, crushOk = !!gov && gov.tau0 <= tauRd2 + 1e-9;
  const ok = !unsupported && rhoOk && crushOk;
  const tauRd1 = (rho: number) => 0.13 * ke * (100 * Math.min(rho, 0.02) * t.fck) ** (1 / 3);
  const verifications: CheckLine[] = unsupported
    ? [check(interior || position.pattern === 'columnShape' || position.pattern === 'openingSide' ? uncoveredLabel(position) : 'rcSheets.nbr6118.v.punchingEdge', false, { clause: interior ? '19.5' : '19.5.2.3, 19.5.2.4', demand: position.position ?? '—' })]
    : [
      check('rcSheets.v.punching', rhoOk, { clause: '19.5.3.2', demand: `τSd = ${fmt(gov!.tau, 3)} MPa`, capacity: `τRd1(ρ = 2 %) = ${fmt(tauRd1(0.02), 3)} MPa`, ratio: ratioOf(gov!.tau, tauRd1(0.02)) }),
      ...(rhoOk && gov!.rhoReq > 0 ? [check('rcSheets.nbr6118.v.punchingRho', true, { clause: '19.5.3.2', demand: `ρ ≥ ${fmt(gov!.rhoReq * 100, 3)} %`, capacity: '≤ 2 %' })] : []),
      check('rcSheets.nbr6118.v.punchingCrush', crushOk, { clause: '19.5.3.1', demand: `τSd,C = ${fmt(gov!.tau0, 3)} MPa`, capacity: `τRd2 = ${fmt(tauRd2, 3)} MPa`, ratio: ratioOf(gov!.tau0, tauRd2) }),
    ];
  const combos: ComboTable = {
    headers: ['ΔN', 'Mu', 'FSd'],
    rows: per.map((x) => ({ combo: x.k.combinationName, values: [fmt(x.k.axialStep, 1), fmt(x.k.unbalancedMoment, 1), fmt(x.k.Vu, 1)], ratio: x.u, ok: x.u <= 1 + 1e-6 })),
  };
  const steps: StepGroup[] = [{
    title: 'rcSheets.g.punching',
    steps: [
      position.position ? { label: `rcSheets.punchPos.${position.position}`, formula: '', value: `${fmt(position.coverageDeg, 0)}°` } : { label: 'rcSheets.s.punchPosition', formula: '', value: '—' },
      { label: 'rcSheets.s.punchSection', formula: 'C1 × C2 · h', value: `${fmt(bx * 100, 0)} × ${fmt(by * 100, 0)} cm · ${fmt(d.thickness * 100, 0)} cm` },
      { label: 'rcSheets.s.punchPerimeter', formula: 'u (C′, 2·d) · d', value: `${fmt(whole)} m${take.kept < 1 ? ` → ${fmt(u)} m` : ''} · ${fmt(dd * 100, 1)} cm` },
      ...(gov ? [
        { label: 'rcSheets.nbr6118.s.punchStress', formula: 'τSd = FSd/(u·d) + K·MSd/(Wp·d); Wp = C1²/2 + C1·C2 + 4·C2·d + 16·d² + 2π·d·C1 (19.5.2.2)', value: `${fmt(gov.tau, 3)} MPa (${gov.k.combinationName})` },
        { label: 'rcSheets.nbr6118.s.punchRho', formula: 'τRd1 = 0.13·ke·(100·ρ·fck)^⅓; ke = 1 + √(20/d) ≤ 2 (19.5.3.2)', value: `ke = ${fmt(ke, 3)} → ρ ≥ ${fmt(gov.rhoReq * 100, 3)} %`, ok: rhoOk },
        { label: 'rcSheets.nbr6118.s.punchCrush', formula: 'τSd,C ≤ 0.27·αv·fcd (19.5.3.1)', value: `${fmt(gov.tau0, 3)} ≤ ${fmt(tauRd2, 3)} MPa`, ok: crushOk },
      ] : []),
      { label: 'rcSheets.s.punchScope', value: '' },
    ],
  }];
  return {
    family: 'punching', key: d.key, name: d.name, level: d.level, demand: d, position: position.position ?? '—',
    vu: gov?.k.Vu ?? 0, phiVc: gov ? tauRd1(Math.max(gov.rhoReq, 0)) * u * dd * 1000 : 0, utilization: gov?.u ?? 0, verifications, combos,
    status: unsupported ? 'none' : ok ? (gov!.rhoReq > 0 ? 'warn' : 'ok') : 'fail', steps, isAdopted: true,
    ...(interior && dd > 0 ? { figure: { ...outline, d: dd, bo: whole, clause: '19.5.2.1', openBearingDeg: null } } : {}),
  };
}
