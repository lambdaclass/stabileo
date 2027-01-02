import { checkSlabJointPunching, jointPosition, withEverySide, type JointPositionResult } from '../slab-punching';
import type { Fmt } from '../format';
import { edgeStep, uncoveredLabel, type PunchingContext, type PunchingDemand, type PunchingRow } from '../punching-row';
import { openingsTake } from '../opening-cut';
import { check, ratioOf, type CheckLine, type ComboTable, type StepGroup } from '../types';
import { matOf, type Ec2Set } from './basis';
import { perimeterAt } from '../../engine/detailing/slab-free-edge';

export const PUNCHING_BETA = { interior: 1.15, edge: 1.4, corner: 1.5 } as const;
const RHO_MAX = 0.02;

export interface PunchingGeom { c1: number; c2: number; u0: number; u1: number }

export function punchingPerimeters(b: number, h: number, d: number, pos: JointPositionResult): PunchingGeom {
  const open = pos.open;
  if (open && pos.position !== 'interior') {
    const u1 = perimeterAt(b, h, 2 * d, open, true), touchB = Math.min(b, b / 2 + (open.px ?? open.nx ?? Infinity)), touchH = Math.min(h, h / 2 + (open.py ?? open.ny ?? Infinity));
    if (pos.position === 'corner') return { c1: b, c2: h, u0: Math.min(3 * d, touchB + touchH), u1 };
    const acrossB = open.px !== undefined || open.nx !== undefined, [c1, c2, touch] = acrossB ? [b, h, touchB] : [h, b, touchH];
    return { c1, c2, u0: Math.min(c2 + 3 * d, c2 + 2 * touch), u1 };
  }
  const bearing = pos.openBearingDeg ?? 0;
  const edgeAlongX = Math.abs(Math.sin((bearing * Math.PI) / 180)) > Math.SQRT1_2;
  const c2 = edgeAlongX ? b : h, c1 = edgeAlongX ? h : b;
  if (pos.position === 'edge') return { c1, c2, u0: Math.min(c2 + 3 * d, c2 + 2 * c1), u1: c2 + 2 * c1 + 2 * Math.PI * d };
  if (pos.position === 'corner') return { c1, c2, u0: Math.min(3 * d, c1 + c2), u1: c1 + c2 + Math.PI * d };
  return { c1: b, c2: h, u0: 2 * (b + h), u1: 2 * (b + h) + 4 * Math.PI * d };
}

/** k of Table 6.1 for c1/c2. */
const kOf = (ratio: number) => (ratio <= 0.5 ? 0.45 : ratio <= 1 ? 0.45 + 0.3 * (ratio - 0.5) : ratio <= 2 ? 0.6 + 0.1 * (ratio - 1) : ratio <= 3 ? 0.7 + 0.1 * (ratio - 2) : 0.8);

/**
 * β·VEd of one combination, in force units so that a transferred moment still counts where VEd is zero:
 * the moments read through 6.4.3(3), (6.43) inside the slab and VEd + k·MEd·u1/W1 (6.39, W1 of 6.41) at an
 * edge or a corner, never under Fig. 6.21N's β·VEd, whose conditions (a braced frame, spans within 25 %)
 * the sheets cannot establish. `more` is how many times over each moment counts where openings take
 * more of W1 than of u1.
 */
export function punchingForce(pos: 'interior' | 'edge' | 'corner', b: number, h: number, d: number, vEd: number, mx: number, my: number, more = { alongB: 1, alongH: 1 }): number {
  const v = Math.max(0, vEd), floor = PUNCHING_BETA[pos] * v;
  if (pos === 'interior') return Math.max(floor, v + 1.8 * Math.hypot((more.alongH * Math.abs(mx)) / (h + 4 * d), (more.alongB * Math.abs(my)) / (b + 4 * d)));
  const along = (c1: number, c2: number, m: number) => {
    const u1 = 2 * (c1 + c2) + 4 * Math.PI * d, w1 = (c1 * c1) / 2 + c1 * c2 + 4 * c2 * d + 16 * d * d + 2 * Math.PI * d * c1;
    return v + kOf(c1 / c2) * Math.abs(m) * (u1 / w1);
  };
  return Math.max(floor, along(h, b, more.alongH * mx), along(b, h, more.alongB * my));
}

export function punchingBeta(pos: 'interior' | 'edge' | 'corner', b: number, h: number, d: number, vEd: number, mx: number, my: number): number {
  return vEd > 1e-9 ? punchingForce(pos, b, h, d, vEd, mx, my) / vEd : PUNCHING_BETA[pos];
}

export function makePunchingRow(set: Ec2Set) {
  return function punchingRow(d: PunchingDemand, c: PunchingContext, fmt: Fmt): PunchingRow {
    const p = set.p, m = matOf(c.fc, c.fy, p);
    const position = withEverySide(jointPosition(d.joint, d.adjoining, 2 * (d.thickness - c.cover - c.topBarDia / 1000), true));
    const r = checkSlabJointPunching({ panelId: d.key, joint: d.joint, position, thickness: d.thickness, cover: c.cover, topBarDiameterMm: c.topBarDia, fc: c.fc, qu: 0, staleAnalysis: false });
    const dd = d.thickness - c.cover - c.topBarDia / 1000;
    const unsupported = r.status === 'UNSUPPORTED' || position.position === null || !(dd > 0);
    const contributions = r.contributions.filter(k => k.status !== 'UNSUPPORTED');
    if (unsupported || !contributions.length || r.unsupported.length > 0 || contributions.length < r.contributions.length) {
      return {
        family: 'punching', key: d.key, name: d.name, level: d.level, demand: d, position: position.position ?? '—', vu: 0, phiVc: 0, utilization: 0,
        verifications: [check(uncoveredLabel(position), false, { clause: '6.4' })], combos: { headers: ['ΔN', 'MEd', 'VEd'], rows: [] },
        status: 'none', steps: [{ title: 'rcSheets.g.punching', steps: [position.position ? { label: `rcSheets.punchPos.${position.position}`, formula: '', value: `${fmt(position.coverageDeg, 0)}°` } : { label: 'rcSheets.s.punchPosition', formula: '', value: '—' }] }], isAdopted: true,
      };
    }
    const pos = position.position!;
    const whole = punchingPerimeters(d.joint.b, d.joint.h, dd, position);
    const outline = { b: d.joint.b, h: d.joint.h, offset: 2 * dd, rounded: true, position: pos, ...(position.open ? { open: position.open } : {}) };
    const take = openingsTake(outline, d.joint.openings), g = { ...whole, u0: whole.u0 * take.kept, u1: whole.u1 * take.kept };
    const forceOf = (x: (typeof contributions)[number]) => {
      const fo = d.joint.forces.find((y) => y.combinationId === x.combinationId);
      return punchingForce(pos, d.joint.b, d.joint.h, dd, x.Vu, fo?.unbalancedMomentX ?? 0, fo?.unbalancedMomentY ?? 0, take);
    };
    const k = Math.min(1 + Math.sqrt(200 / (dd * 1000)), 2);
    const vmin = p.vminCoeff * k ** 1.5 * Math.sqrt(m.fckShear);
    const vrdcAt = (rho: number) => Math.max(p.crdc * k * (100 * Math.min(rho, RHO_MAX) * m.fckShear) ** (1 / 3), vmin);
    const vAt = (x: (typeof contributions)[number], u: number) => forceOf(x) / (u * dd * 1000);
    const gov = contributions.reduce((w, x) => (vAt(x, g.u1) > vAt(w, g.u1) ? x : w));
    const govForce = forceOf(gov), beta = gov.Vu > 1e-9 ? govForce / gov.Vu : PUNCHING_BETA[pos];
    const vEd = vAt(gov, g.u1), vEd0 = Math.max(...contributions.map((x) => vAt(x, g.u0)));
    const rhoReq = vEd <= vmin ? 0 : (vEd / (p.crdc * k)) ** 3 / (100 * m.fckShear);
    const vrdc = vrdcAt(rhoReq);
    const concreteOk = rhoReq <= RHO_MAX + 1e-12;
    const nu = 0.6 * (1 - m.fckShear / 250);
    const vrdMax = set.punchingMaxCoeff * nu * m.fcdShear;
    const maxOk = vEd0 <= vrdMax + 1e-9;
    const fywdEf = Math.min(250 + 0.25 * dd * 1000, m.fyd);
    const vrdc2 = vrdcAt(RHO_MAX);
    const asw = concreteOk ? 0 : (Math.max(0, vEd - 0.75 * vrdc2) * g.u1 * dd) / (1.5 * (1 / 0.75) * fywdEf) * 1e4;
    const uOut = govForce / (vrdc2 * dd * 1000);
    const capForce = govForce > 1e-9 ? (vrdc * g.u1 * dd * 1000 * gov.Vu) / govForce : (vrdc * g.u1 * dd * 1000) / beta;

    const edgeMoments = contributions.filter((x) => { const fo = d.joint.forces.find((y) => y.combinationId === x.combinationId); return Math.abs(fo?.unbalancedMomentX ?? 0) + Math.abs(fo?.unbalancedMomentY ?? 0) > 1e-9; }).map((x) => x.combinationName);
    const verifications: CheckLine[] = [
      check('rcSheets.v.punching', concreteOk, { clause: '6.4.3(2), 6.4.4(1)', demand: `vEd = ${fmt(vEd, 3)} MPa`, capacity: `${fmt(concreteOk ? vrdc : vrdc2, 3)} MPa`, ratio: ratioOf(vEd, concreteOk ? vrdc : vrdc2) }),
      check('rcSheets.ec2.v.punchingMax', maxOk, { clause: '6.4.5(3)', demand: `vEd,0 = ${fmt(vEd0, 3)} MPa`, capacity: `${fmt(vrdMax, 3)} MPa`, ratio: ratioOf(vEd0, vrdMax) }),
      ...(concreteOk && rhoReq > 0 ? [check('rcSheets.ec2.v.punchingRho', true, { clause: '6.4.4(1)', demand: `ρl ≥ ${fmt(rhoReq * 100, 3)} %`, capacity: `≤ ${fmt(RHO_MAX * 100, 0)} %` })] : []),
      ...(pos !== 'interior' && edgeMoments.length ? [check('rcSheets.ec2.u.punchEdgeMoment', false, { clause: '6.4.3(4)', demand: edgeMoments.join(', '), capacity: '—' })] : []),
      ...(!concreteOk ? [check('rcSheets.ec2.v.punchingLinks', false, { clause: '6.4.5(1), 9.4.3', demand: `Asw ≥ ${fmt(asw)} cm² / perimeter, sr = 0.75·d`, capacity: '—' })] : []),
    ];
    const combos: ComboTable = {
      headers: ['ΔN', 'MEd', 'VEd'],
      rows: contributions.map((x) => {
        const ratio = Math.max(ratioOf(vAt(x, g.u1), concreteOk ? vrdc : vrdc2), ratioOf(vAt(x, g.u0), vrdMax));
        return { combo: x.combinationName, values: [fmt(x.axialStep, 1), fmt(x.unbalancedMoment, 1), fmt(x.Vu, 1)], ratio, ok: ratio <= 1 + 1e-6 };
      }),
    };
    const steps: StepGroup[] = [{
      title: 'rcSheets.g.punching',
      steps: [
        { label: `rcSheets.punchPos.${pos}`, formula: '', value: `${fmt(position.coverageDeg, 0)}°` },
        { label: 'rcSheets.s.punchSection', formula: 'c1 × c2 · h', value: `${fmt(d.joint.b * 100, 0)} × ${fmt(d.joint.h * 100, 0)} cm · ${fmt(d.thickness * 100, 0)} cm` },
        ...edgeStep(position.open, fmt),
        { label: 'rcSheets.ec2.s.punchDepth', formula: 'deff = h − c − Ø (6.4.2(1))', value: `${fmt(dd * 100, 1)} cm` },
        { label: 'rcSheets.ec2.s.punchPerimeters', formula: pos === 'interior' ? 'u0 = 2(c1 + c2); u1 = 2(c1 + c2) + 4π·d' : pos === 'edge' ? 'u0 = min(c2 + 3d; c2 + 2·min(c1; a1)); u1 = c2 + 2·a1 + 2π·d; a1 = c1/2 + e1' : 'u0 = min(3d; min(c1; a1) + min(c2; a2)); u1 = a1 + a2 + π·d; ai = ci/2 + ei', value: `${fmt(whole.u0, 3)} · ${fmt(whole.u1, 3)} m${take.kept < 1 ? ` → ${fmt(g.u0, 3)} · ${fmt(g.u1, 3)} m` : ''}` },
        { label: 'rcSheets.ec2.s.punchBeta', formula: pos === 'interior' ? 'β = max(1.15; 1 + 1.8·√((ey/bz)² + (ez/by)²)) (6.43, Fig. 6.21N)' : `β = max(${fmt(PUNCHING_BETA[pos], 2)}; 1 + k·(MEd/VEd)·u1/W1) (6.39, 6.41, Fig. 6.21N)`, value: fmt(beta, 2) },
        { label: 'rcSheets.ec2.s.punchVu', formula: 'VEd = ΔN − ΣVb; vEd = β·VEd/(u·d) (6.38)', value: `${fmt(gov.Vu)} kN (${gov.combinationName}) → ${fmt(vEd, 3)} MPa` },
        { label: 'rcSheets.ec2.s.punchVrdc', formula: 'vRd,c = CRd,c·k·(100·ρl·fck)^⅓ ≥ vmin = 0.035·k^1.5·√fck; ρl = √(ρly·ρlz) ≤ 0.02 (6.47)', value: `k = ${fmt(k, 3)}; vmin = ${fmt(vmin, 3)} MPa; ρl,req = ${fmt(rhoReq * 100, 3)} %`, ok: concreteOk },
        { label: 'rcSheets.ec2.s.punchMax', formula: `vEd,0 = β·VEd/(u0·d) ≤ ${fmt(set.punchingMaxCoeff, 1)}·ν·fcd, ν = 0.6(1 − fck/250) (6.4.5(3))`, value: `${fmt(vEd0, 3)} ≤ ${fmt(vrdMax, 3)} MPa`, ok: maxOk },
        ...(!concreteOk ? [
          { label: 'rcSheets.ec2.s.punchLinks', formula: 'vRd,cs = 0.75·vRd,c + 1.5·(d/sr)·Asw·fywd,ef/(u1·d), fywd,ef = 250 + 0.25·d ≤ fywd (6.52)', value: `Asw = ${fmt(asw)} cm²` },
          { label: 'rcSheets.ec2.s.punchOut', formula: 'uout,ef = β·VEd/(vRd,c·d) (6.54, 6.4.5(4))', value: `${fmt(uOut, 2)} m` },
        ] : []),
        { label: 'rcSheets.ec2.s.punchScope', value: '' },
      ],
    }];
    const ok = verifications.every((v) => v.ok);
    return {
      family: 'punching', key: d.key, name: d.name, level: d.level, demand: d, position: pos,
      vu: gov.Vu, phiVc: capForce, utilization: Math.max(ratioOf(vEd, concreteOk ? vrdc : vrdc2), ratioOf(vEd0, vrdMax)), verifications, combos,
      status: ok ? (rhoReq > 0 ? 'warn' : 'ok') : 'fail', steps, isAdopted: true,
        figure: { ...outline, d: dd, bo: whole.u1, clause: '6.4.2', openBearingDeg: position.openBearingDeg },
    };
  };
}
