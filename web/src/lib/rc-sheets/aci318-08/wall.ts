import { barArea, roundDown } from '../bars';
import type { Fmt } from '../format';
import { grownWallMesh } from '../wall-curtain-layout';
import { wallBoundaryFits } from '../wall-member';
import { WALL_MESH_CHECK } from '../wall-mesh-notice';
import { WALL_BASE_FORMULA, boundaryBars, nextWallBar, wallLabel, wallShearGoverning, type WallContext, type WallDemand, type WallRow } from '../wall-row';
import { check, isGenerous, ratioOf, type CheckLine, type ComboTable, type StepGroup, type WallAdopted } from '../types';
import { aci08Mat, ldOf, materialLimit, tensionLapOf, type Aci08Mat, type Aci08Set } from './basis';
import { materialSteps } from './steps';
import { alphaC, evaluateWall, wallShear, type WallEval } from './wall-design';

const T_MIN = 0.1, AXIAL_MAX = 0.35;

const ok1 = (v: number) => v <= 1 + 1e-6;
const steelOk = (e: WallEval) => e.rhoL >= e.limits.rhoL - 1e-9 && e.rhoT >= e.limits.rhoT - 1e-9;

function proposeWall(d: WallDemand, c: WallContext, t: Aci08Mat): { a: WallAdopted; e: WallEval; iterations: number } {
  const probe = evaluateWall(d, c, t, { vertical: { diameter: c.barDia, spacing: 0.2 }, horizontal: { diameter: c.barDia, spacing: 0.2 }, curtains: 1 });
  const { curtains, sMaxV, sMaxH } = probe.limits, thickestBoundary = t.set.walls === 'ds60' ? d.thickness * 1000 / 9 : Infinity;
  const meshFor = (rho: number, most: number) => ({ diameter: c.barDia, spacing: Math.max(0.075, roundDown(Math.min(most, curtains * barArea(c.barDia) * 1e-4 / Math.max(rho * d.thickness, 1e-9)))) });
  let a: WallAdopted = { vertical: meshFor(probe.limits.rhoL, sMaxV), horizontal: meshFor(Math.max(probe.limits.rhoT, probe.rhoTShear), sMaxH), curtains };
  let e = evaluateWall(d, c, t, a), iterations = 0;
  const boundaries = boundaryBars(c.diameters).filter((x) => x <= thickestBoundary + 1e-9).flatMap((diameter) => [2, 4, 6, 8, 10, 12].map((count) => ({ count, diameter })))
    .sort((p, q) => p.count * barArea(p.diameter) - q.count * barArea(q.diameter));
  const closer = (mesh: 'vertical' | 'horizontal') => {
    const spacing = a[mesh].spacing;
    a = spacing > 0.1 + 1e-9 ? { ...a, [mesh]: { ...a[mesh], spacing: roundDown(spacing - 0.025) } } : grownWallMesh(d.thickness, c.cover, a, mesh, nextWallBar(c.diameters, a[mesh].diameter));
  };
  while (iterations < 24 && !(e.pm.every(ok1) && e.out.every(ok1) && e.slender.every(ok1) && e.shear.every(ok1) && steelOk(e))) {
    iterations++;
    if (!e.pm.every(ok1)) {
      const now = a.boundary ? a.boundary.count * barArea(a.boundary.diameter) : 0;
      const next = boundaries.find((b) => b.count * barArea(b.diameter) > now + 1e-9 && wallBoundaryFits(d.length, d.thickness, c.cover, { ...a, boundary: b }));
      if (next) a = { ...a, boundary: next };
      else closer('vertical');
    }
    if (!e.outV.every(ok1) || !e.slender.every(ok1) || e.rhoL < e.limits.rhoL - 1e-9) closer('vertical');
    if (!e.shear.every(ok1) || !e.outH.every(ok1) || e.rhoT < e.limits.rhoT - 1e-9) closer('horizontal');
    e = evaluateWall(d, c, t, a);
  }
  return { a, e, iterations };
}

export const wallRowForSet = (set: Aci08Set) => (d: WallDemand, c: WallContext, adopted: WallAdopted | undefined, fmt: Fmt): WallRow => {
  const decree = set.walls === 'ds60', peru = set.walls === 'e060', { ntc } = set;
  const t = aci08Mat(c.mat, set), { ref } = set, found = proposeWall(d, c, t);
  const a = adopted ?? found.a, e = adopted ? evaluateWall(d, c, t, a) : found.e, lim = e.limits;
  const top = (xs: number[]) => xs.reduce((w, x, i) => (x > xs[w]! ? i : w), 0), most = (xs: number[]) => Math.max(0, ...xs);
  const nameOf = (xs: number[]) => d.combos[top(xs)]?.combo ?? '', pct = (x: number) => `${fmt(x * 100, 3)} %`;
  const gov = wallShearGoverning(d.combos, e.shear, e.phiVn), rhoTNeed = Math.max(lim.rhoT, e.rhoTShear);
  const shearClause = ref(decree ? '21.9.4, 9.3.4' : '11.9'), steelClause = ref(!lim.heavy && !peru ? '14.3' : decree ? '21.9.2.1' : '11.9.9');
  const tMin = peru ? Math.max(T_MIN, d.height / 25) : T_MIN, aspect = (c.wallHeight ?? d.height) / d.length;
  const lengthMost = e.axial >= 0.3 ? 40 : 70, lt = d.length / d.thickness;
  const bounded = !!a.boundary && a.boundary.count > 0, thinWall = d.thickness < d.height / 16 - 1e-9;
  const verifications: CheckLine[] = [
    ...materialLimit(t, fmt),
    ...((d.baseElements ?? 2) < 2 ? [check(WALL_MESH_CHECK, false, { clause: '', demand: String(d.baseElements ?? 0), capacity: '≥ 2' })] : []),
    ...(d.base && d.base.held < d.base.nodes ? [check('rcSheets.v.wallBase', false, { clause: '', demand: `${d.base.held} / ${d.base.nodes}`, capacity: `${d.base.nodes} / ${d.base.nodes}` })] : []),
    check('rcSheets.v.wallPM', e.pm.every(ok1), { clause: ref('14.4, 10.2, 10.3'), demand: nameOf(e.pm), ratio: most(e.pm) }),
    ...(decree ? [check('rcSheets.aci08.v.wallAxial', e.axial <= AXIAL_MAX + 1e-9, { clause: ref('21.9.5.3'), demand: `Pu = ${fmt(e.axial, 3)}·f'c·Ag`, capacity: "≤ 0.35·f'c·Ag", ratio: e.axial / AXIAL_MAX })] : []),
    check('rcSheets.v.wallShear', e.shear.every(ok1), { clause: shearClause, demand: `${fmt(gov.vu)} kN`, capacity: `${fmt(gov.capacity)} kN`, ratio: gov.ratio }),
    check('rcSheets.v.wallOut', e.out.every(ok1), { clause: ref('14.4, 10.2'), demand: nameOf(e.out), ratio: most(e.out) }),
    ...(e.slender.some((x) => x > 0) ? [check('rcSheets.aci08.v.wallSlender', e.slender.every(ok1), { clause: ref(decree && thinWall ? '21.9.1.1, 10.10.6' : '14.4, 10.10.6'), demand: `${nameOf(e.slender)} · δns = ${fmt(e.delta, 2)}`, ratio: most(e.slender) })] : []),
    check('rcSheets.v.wallRhoL', e.rhoL >= lim.rhoL - 1e-9, { clause: steelClause, demand: pct(lim.rhoL), capacity: pct(e.rhoL), ratio: ratioOf(lim.rhoL, e.rhoL) }),
    check('rcSheets.v.wallRhoT', e.rhoT >= rhoTNeed - 1e-9, { clause: steelClause, demand: pct(rhoTNeed), capacity: pct(e.rhoT), ratio: ratioOf(rhoTNeed, e.rhoT) }),
    check('rcSheets.v.wallCurtains', a.curtains >= lim.curtains, { clause: ref(decree ? '21.9.2.2' : '14.3.4'), demand: `t = ${fmt(d.thickness * 100, 0)} cm`, capacity: `${a.curtains} ≥ ${lim.curtains}` }),
    check('rcSheets.v.wallSpacing', a.vertical.spacing <= lim.sMaxV + 1e-6 && a.horizontal.spacing <= lim.sMaxH + 1e-6, { clause: ref(lim.heavy && !decree ? (peru ? '11.10.10.2, 11.10.10.4' : '11.9.9.3, 11.9.9.5') : '14.3.5'), capacity: `V ≤ ${fmt(lim.sMaxV * 100, 0)} · H ≤ ${fmt(lim.sMaxH * 100, 0)} cm` }),
    ...(decree && bounded ? [check('rcSheets.aci08.v.wallBoundaryBar', a.boundary!.diameter <= d.thickness * 1000 / 9 + 1e-9, { clause: ref('21.9.2.4'), demand: `Ø${a.boundary!.diameter}`, capacity: `≤ t/9 = ${fmt(d.thickness * 1000 / 9, 1)} mm` })] : []),
    ...(ntc ? [check('rcSheets.aci08.v.wallProportion', lt <= lengthMost + 1e-9, { clause: 'Tabla 6.5.3.1', demand: `ℓw/h = ${fmt(lt, 1)}`, capacity: `≤ ${lengthMost}` })] : []),
    check('rcSheets.v.wallThickness', d.thickness >= tMin - 1e-6, { clause: peru ? '21.9.3.2' : ref('14.5.3.1'), demand: `${fmt(d.thickness * 100, 0)} cm`, capacity: `≥ ${fmt(tMin * 100, peru ? 1 : 0)} cm` }),
  ];
  const allOk = verifications.every((v) => v.ok), generous = isGenerous(verifications);
  const combos: ComboTable = {
    headers: ['Pu', 'Mu', 'Vu', 'Mv', 'Mh'],
    rows: d.combos.map((k, i) => {
      const ratio = Math.max(e.pm[i] ?? 0, e.shear[i] ?? 0, e.out[i] ?? 0, e.slender[i] ?? 0);
      return { combo: k.combo, values: [k.pu, k.mu, k.vu, k.muV, k.muH].map((x) => fmt(x, 1)), ratio, ok: ok1(ratio) };
    }),
  };
  const labelOf = (x: WallAdopted) => (x.boundary && x.boundary.count > 0 ? `${x.boundary.count} Ø${x.boundary.diameter}` : '—');
  const s0 = wallShear(t, d.length, d.thickness, 0, 0, aspect), gross = decree || peru || !!ntc;
  const steps: StepGroup[] = [
    {
      title: 'rcSheets.g.data',
      steps: [
        { label: 'rcSheets.s.wallGeometry', formula: 'ℓw × hw × h', value: `${fmt(d.length)} × ${fmt(d.height)} m × ${fmt(d.thickness * 100, 0)} cm` },
        ...materialSteps(t, fmt),
        { label: 'rcSheets.s.wallBase', formula: WALL_BASE_FORMULA, value: '' },
        { label: 'rcSheets.s.vu', formula: 'Vu', value: `${fmt(gov.vu)} kN (${gov.combo})` },
        { label: decree ? 'rcSheets.aci08.s.wallScopeDecree' : ntc ? 'rcSheets.aci08.s.ntcWallScope' : 'rcSheets.aci08.s.wallScope', formula: decree ? '21.9' : ref('11.9, 14.3'), value: '' },
      ],
    },
    {
      title: 'rcSheets.g.wallShear',
      steps: [
        { label: 'rcSheets.s.vc', formula: decree ? `αc·√f'c·Acv, αc = 0.17 (${ref('21.9.4.1')})` : peru || ntc ? `αc·√f'c·Acw, αc = ${fmt(alphaC(aspect))}, hm/ℓm = ${fmt(aspect)} (${ntc ? '6.5.5.3.3' : '11.10.5'})` : `0.17·√f'c·h·d, d = 0.8·ℓw (${ref('11.9.4, 11.9.5')})`, value: `${fmt(s0.vc)} kN` },
        { label: 'rcSheets.s.wallRhoTReq', formula: gross ? 'ρt ≥ (Vu/φ − Vc)/(Acv·fyt)' : 'ρt ≥ (Vu/φ − Vc)/(h·d·fyt)', value: pct(e.rhoTShear) },
        { label: 'rcSheets.s.wallMin', formula: `ρℓ · ρt (${steelClause})`, value: `${fmt(lim.rhoL * 100, 3)} · ${fmt(lim.rhoT * 100, 3)} %` },
        { label: 'rcSheets.s.wallVn', formula: ntc ? `φ = ${s0.phi}; Vu ≤ 0.63·√f'c·Acv (6.5.5.3.2)` : `φ = ${s0.phi}; Vn ≤ 0.83·√f'c·${gross ? 'Acv' : 'h·d'}`, value: `${fmt(gov.capacity)} kN`, ok: e.shear.every(ok1) },
      ],
    },
    {
      title: 'rcSheets.g.wallFlexure',
      steps: [
        { label: 'rcSheets.s.wallBoundary', formula: 'As (Pu, Mu)', value: labelOf(a) },
        { label: 'rcSheets.s.wallPM', formula: 'φMn(Pu) ≥ Mu', value: `${fmt(most(e.pm), 3)} (${nameOf(e.pm)})`, ok: e.pm.every(ok1) },
        { label: 'rcSheets.s.wallOut', formula: 'Mv, Mh ≤ φMn (b = 1 m)', value: fmt(most(e.out), 3), ok: e.out.every(ok1) },
        ...(e.slender.some((x) => x > 0) ? [{ label: 'rcSheets.s.magnifier', formula: 'δns = 1/(1 − Pu/(0.75·Pc)); Pc = π²·0.25·Ec·Ig/ℓu²; Mc = δns·max(Mv; Pu·' + (ntc ? 'max(0.05·h; 20 mm))' : '(15 + 0.03·h))'), value: `${fmt(e.delta, 3)} → ${fmt(most(e.slender), 3)}`, ok: e.slender.every(ok1) }] : []),
      ],
    },
    {
      title: 'rcSheets.g.proposal',
      steps: [{ label: 'rcSheets.s.adopted', formula: wallLabel(a), value: '' }, adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'ρmin → As,ends → (Pu, Mu), Vu, (Mv, Mh)', value: String(found.iterations) }],
    },
  ];
  const lapOf = (dia: number, over300 = false) => tensionLapOf(ldOf(t, dia, over300, c.cover * 1000 >= dia));
  return {
    family: 'wall', key: d.key, name: d.name, level: d.level, length: d.length, height: d.height, thickness: d.thickness, demand: d,
    req: { rhoL: lim.rhoL, rhoT: rhoTNeed, sMaxV: lim.sMaxV, sMaxH: lim.sMaxH, curtains: lim.curtains, boundary: labelOf(found.a) },
    proposed: found.a, adopted: a, isAdopted: !!adopted, iterations: adopted ? 0 : found.iterations, verifications, combos,
    utilization: Math.max(0, ...e.pm, ...e.shear, ...e.out, ...e.slender),
    cover: c.cover, hLap: lapOf(a.horizontal.diameter, true),
    vLaps: [...new Set([a.vertical.diameter, ...(bounded ? [a.boundary!.diameter] : [])])].map((dia) => ({ dia, lap: lapOf(dia) })),
    status: allOk ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
    ...(c.tieDiameters ? { tieDiameters: c.tieDiameters } : {}), ...(c.minTieSpacing !== undefined ? { minTieSpacing: c.minTieSpacing } : {}),
  };
};
